import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import {
  copyFile,
  cp,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { readPaths } from "../.pi/lib/game-paths.ts";
import { buildTml, prepare } from "../.pi/lib/tml-build.ts";
import { validateWorldPair } from "../tools/world/edit-native.ts";

const repo = resolve(import.meta.dirname, "..");
const enabled = process.env.TERRA_TEST_WORLD_EDIT_NATIVE === "1";
const pair = ["world.wld", "world.twld"];
const readPair = (dir) =>
  Promise.all(pair.map((file) => readFile(join(dir, file))));

test(
  "the real loader warns on furniture records but rejects an unreadable world",
  {
    skip: !enabled,
    timeout: 600_000,
  },
  async (t) => {
    const root = await mkdtemp(join(tmpdir(), "tml-edit-test-"));
    if (process.env.TERRA_KEEP_WORLD_EDIT_TEST !== "1")
      t.after(() => rm(root, { recursive: true, force: true }));
    t.diagnostic(root);
    const { tmlDir } = readPaths(repo);
    assert.ok(
      tmlDir,
      "Configure the installed loader before running this test",
    );

    const built = await buildTml({
      tmlDir,
      sourceDir: join(repo, "scripts", "fixtures", "LabEditFixture"),
      root: join(root, "target"),
    });
    const target = {
      name: "LabEditFixture",
      version: built.version,
      artifact: built.artifact,
      artifactHash: createHash("sha256")
        .update(await readFile(built.artifact))
        .digest("hex"),
    };

    async function loadFixture(name, from) {
      const ctx = prepare(tmlDir, join(root, name));
      const worlds = join(ctx.save, "Worlds");
      const world = join(worlds, pair[0]);
      const report = join(ctx.root, "fixture.json");
      await mkdir(worlds);
      await copyFile(target.artifact, join(ctx.mods, target.name + ".tmod"));
      await writeFile(
        join(ctx.mods, "enabled.json"),
        JSON.stringify([target.name]),
      );
      const args = [
        "-modpath",
        ctx.mods,
        "-world",
        world,
        "-ip",
        "127.0.0.1",
        "-port",
        "0",
        "-noupnp",
        "-password",
        randomUUID(),
        "-autoshutdown",
      ];
      if (from) {
        for (const file of pair)
          await copyFile(join(from, file), join(worlds, file));
        ctx.env.TERRA_WORLD_EDIT_CHECK = report;
      } else {
        ctx.env.TERRA_WORLD_EDIT_FIXTURE = "seed";
        args.push(
          "-autocreate",
          "1",
          "-worldname",
          "world",
          "-seed",
          "4828913",
        );
      }
      await ctx.run(args);
      return { worlds, report };
    }

    const { worlds: source } = await loadFixture("seed");
    const original = await readPair(source);
    const { readWld, readTwld, writeWld, writeTwld } =
      await import("../tools/world/codec.mjs");
    async function makeCandidate(name, edit) {
      const working = join(root, name);
      await mkdir(working);
      const [world, sidecar] = [
        await readWld(original[0]),
        readTwld(original[1]),
      ];
      edit(world, sidecar);
      await Promise.all([
        writeFile(join(working, pair[0]), writeWld(world)),
        writeFile(join(working, pair[1]), writeTwld(sidecar)),
      ]);
      return working;
    }

    async function validate(name, working, packageIdentity = target) {
      const stage = join(root, `validate-${name}`);
      await mkdir(stage);
      const before = await readPair(working);
      try {
        return await validateWorldPair({
          tmlDir,
          stage,
          working,
          target: packageIdentity,
        });
      } finally {
        assert.deepEqual(await readPair(working), before);
      }
    }

    const edited = await makeCandidate("edited", (world, sidecar) => {
      const tiles = world.worldTiles.tiles;
      tiles.setTile(152, 152, { ...tiles.getTile(152, 152), blockId: 1 });
      tiles.setTile(154, 154, { wallId: 2, wireRed: true });
      tiles.setTile(156, 152, {
        ...tiles.getTile(156, 152),
        liquidType: 4,
        liquidAmount: 125,
      });
      sidecar.modData.find(
        (entry) => entry.name === "FixtureSystem",
      ).data.progress = 819;
    });
    const loaded = await validate("edited", edited);
    assert.deepEqual(
      [loaded.verification.width, loaded.verification.height],
      [4200, 1200],
    );
    assert.equal(loaded.verification.tmlVersion, built.version);
    assert.equal(loaded.verification.targetVersion, "0.1");
    const independent = await loadFixture("independent", edited);
    assert.deepEqual(JSON.parse(await readFile(independent.report, "utf8")), {
      progress: 819,
      chest: { stack: 7, level: 73, name: "LabEditFixture/FixtureItem" },
      charge: 421,
      type: "LabEditFixture/FixtureTile",
      cleared: true,
      wire: true,
      stone: 1,
      paint: 3,
      wall: 2,
      liquid: 3,
      amount: 125,
    });

    const objects = JSON.parse(await readFile(join(repo, "docs/game-data/tile-objects.json"), "utf8"));
    const furniture = await makeCandidate("furniture", (world) => {
      for (const [name, left, top] of [["WeaponsRack2", 170, 150], ["Dressers", 175, 150]]) {
        const { id, styles } = objects["Terraria/" + name];
        styles[0].frames.forEach((row, y) => row.forEach(([frameX, frameY], x) =>
          world.worldTiles.tiles.setTile(left + x, top + y, { blockId: id, frameX, frameY })));
      }
    });
    const { verification: { warnings } } = await validate("furniture", furniture);
    assert.deepEqual(warnings.filter(w => w.includes("(170, 150)") || w.includes("(175, 150)")), [
      "Missing TileEntity for WeaponsRack2 at (170, 150)",
      "Missing Chest for Dressers at (175, 150)",
    ]);
    assert.ok(!warnings.some(w => w.includes("(159, 154)")));

    for (const [name, x, y, reason] of [
      ["missing-chest-part", 160, 155, /invalid chest footprint/i],
      ["missing-sign-part", 167, 155, /invalid sign footprint/i],
    ]) {
      const invalid = await makeCandidate(name, (world) =>
        world.worldTiles.tiles.setTile(x, y, {}),
      );
      const result = await validate(name, invalid);
      assert.match(result.verification.warnings.join("\n"), reason);
    }
    const invalidEntity = await makeCandidate("orphan-entity", (_, sidecar) => {
      const record = sidecar.tileEntities.find(
        (entity) => entity.name === "FixtureEntity",
      );
      record.X++;
    });
    const orphan = await validate("orphan-entity", invalidEntity);
    assert.match(orphan.verification.warnings.join("\n"), /missing tile entity/i);

    const corrupt = await makeCandidate("corrupt", () => {});
    await writeFile(join(corrupt, pair[0]), original[0].subarray(0, -1));
    // Even a good backup next to the candidate cannot certify a failed primary load.
    await copyFile(join(source, pair[0]), join(corrupt, pair[0] + ".bak"));
    await assert.rejects(
      validate("corrupt", corrupt),
      /native world load did not complete/i,
    );
    const sourceDir = join(root, "updated-src", target.name);
    await cp(join(repo, "scripts", "fixtures", target.name), sourceDir, { recursive: true });
    const buildFile = join(sourceDir, "build.txt");
    const buildText = await readFile(buildFile, "utf8");
    await writeFile(buildFile, buildText.replace("version = 0.1", "version = 1.2"));
    const updated = await buildTml({ tmlDir, sourceDir, root: join(root, "updated-target") });
    const reloaded = await validate("updated-target", edited, {
      ...target,
      version: updated.version,
      artifact: updated.artifact,
      artifactHash: createHash("sha256").update(await readFile(updated.artifact)).digest("hex"),
    });
    assert.equal(reloaded.verification.targetVersion, "1.2");
    assert.deepEqual(await readPair(source), original);
  },
);

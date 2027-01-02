import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { realpathSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { gzipSync } from "node:zlib";
import { sha, treeHash } from "../.pi/lib/mod-artifacts.ts";
import { readTwld } from "../tools/world/codec.mjs";
import { readEditProject, readWorkingWorld, saveWorldEdits } from "../tools/world/edit-store.mjs";
import { tmodBytes } from "./fixtures/tmod.mjs";
import { fixtureWorld, height, seed, width } from "./fixtures/world.mjs";

const text = value => {
  const bytes = Buffer.from(value);
  const length = Buffer.alloc(2);
  length.writeUInt16BE(bytes.length);
  return Buffer.concat([length, bytes]);
};
const field = (type, name, value) => Buffer.concat([Buffer.from([type]), text(name), value]);
const compound = (...fields) => Buffer.concat([...fields, Buffer.from([0])]);
const originalSidecar = mods => gzipSync(field(10, "", compound(
  field(10, "0header", compound(
    field(9, "usedMods", Buffer.concat([Buffer.from([8, 0, 0, 0, mods.length]), ...mods.map(text)])),
    field(10, "generatedWithMods", compound(field(8, "SeedHistory", text("0.1")))),
  )),
  field(8, "unchanged", text("value")),
)));

async function setup(t, bound) {
  const workspace = realpathSync.native(await mkdtemp(join(tmpdir(), "world-binding-")));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  const root = join(workspace, "your_mods", "coast");
  const world = join(root, "world");
  const manifestPath = join(world, "project.world.json");
  const tmlDir = join(workspace, "tModLoader");
  const loader = join(tmlDir, "tModLoader.dll");
  const source = join(root, "src", "Coast");
  const record = join(root, "obj", "validation");
  const usedMods = bound ? ["Coast"] : [];
  for (const dir of ["working", "original"]) {
    await mkdir(join(world, dir), { recursive: true });
    await writeFile(join(world, dir, "world.wld"), fixtureWorld());
    await writeFile(join(world, dir, "world.twld"), originalSidecar(usedMods));
  }
  await mkdir(tmlDir);
  await writeFile(loader, "current loader");
  await writeFile(join(workspace, ".gamer-agent.local.json"), JSON.stringify({ tmlDir }));
  async function compile(sourceVersion) {
    await mkdir(source, { recursive: true });
    await writeFile(join(source, "build.txt"), "version = " + sourceVersion);
    const id = randomUUID();
    const output = join(record, id, "save", "Mods");
    const artifact = join(output, "Coast.tmod");
    await mkdir(output, { recursive: true });
    await writeFile(artifact, tmodBytes("Coast", sourceVersion));
    const artifactHash = sha(artifact);
    await writeFile(join(record, "current.json"), JSON.stringify({
      id, ok: true, kind: "tml", mod: root, name: "Coast", artifact, artifactHash,
      inputHash: treeHash(source), tmlDir, loaderHash: sha(loader),
    }));
    return { artifact, artifactHash, name: "Coast", version: "1.0.0" };
  }
  const manifest = {
    version: 1, seed, width, height, tmlVersion: "0.5.0",
    working: { wld: "working/world.wld", twld: "working/world.twld" },
    hashes: Object.fromEntries(["wld", "twld"].map(ext => [ext, sha(join(world, "working", "world." + ext))])),
    ...(bound && { target: { name: "Coast", version: "0.1", artifactHash: "0".repeat(64) } }),
  };
  await writeFile(manifestPath, JSON.stringify(manifest));
  const read = () => readEditProject(manifestPath);
  const input = async () => ({
    manifestPath, tmlDir, baseRevision: read().revision,
    raw: await readWorkingWorld(read()),
  });
  const sidecar = async dir => readTwld(await readFile(join(dir, "world.twld")));
  return { manifest, compile, read, input, sidecar, world, source };
}

const receipt = targetVersion => ({
  verification: { width, height, tmlVersion: "1.0.0", targetVersion },
  timings: {},
});

test("binds a vanilla world on successful verification and preserves generation history", async t => {
  const { manifest, compile, read, input, sidecar, world } = await setup(t, false);
  const built = await compile("1.2");
  const request = { ...await input(), mod: true };
  const verify = async ({ working, target, tmlVersion }) => {
    assert.deepEqual(target, built);
    assert.equal(tmlVersion, undefined);
    assert.deepEqual((await sidecar(working))["0header"], {
      usedMods: ["Coast"],
      generatedWithMods: { SeedHistory: "0.1" },
    });
    assert.deepEqual(read().manifest, manifest);
    assert.deepEqual((await sidecar(join(world, "working")))["0header"].usedMods, []);
  };
  await assert.rejects(saveWorldEdits(request, async args => {
    await verify(args);
    throw Error("native verification failed");
  }), /native verification failed/);
  assert.deepEqual(read().manifest, manifest);
  assert.deepEqual(request.raw.twld["0header"].usedMods, []);
  await saveWorldEdits(request, async args => {
    await verify(args);
    return receipt("1.2.0");
  });
  assert.deepEqual(request.raw.twld["0header"].usedMods, ["Coast"]);
  const { target, tmlVersion, hashes } = read().manifest;
  assert.deepEqual(target, { name: "Coast", version: "1.2.0", artifactHash: built.artifactHash });
  assert.equal(tmlVersion, "1.0.0");
  assert.deepEqual(hashes, manifest.hashes);
  assert.deepEqual(await sidecar(join(world, "original")), readTwld(originalSidecar([])));
  assert.deepEqual(await sidecar(join(world, "working")), {
    "0header": { usedMods: ["Coast"], generatedWithMods: { SeedHistory: "0.1" } },
    unchanged: "value",
  });
});

test("save refreshes optional terrain without exposing it or keeping stale layouts", async t => {
  const { compile, read, input } = await setup(t, true);
  const first = { tiles: { "Coast/Crystal": { solid: true, eightWay: true } }, walls: {} };
  const next = { tiles: {}, walls: { "Coast/Plain": {} } };
  for (const [version, terrain] of [["1.2", first], ["1.3", next], ["1.4", undefined]]) {
    await compile(version);
    const report = receipt(version);
    if (terrain) report.verification.terrain = terrain;
    const result = await saveWorldEdits(await input(), async () => report);
    assert.deepEqual(read().manifest.terrain, terrain);
    assert.ok(!("terrain" in result.verification));
  }
});

test("reloads a bound world with the current verified same-name build", async t => {
  const { compile, read, input, sidecar, source, world } = await setup(t, true);
  const first = await compile("1.2");
  await saveWorldEdits(await input(), async ({ target }) => {
    assert.deepEqual(target, first);
    return receipt("1.2.0");
  });
  const published = read().manifest;
  await writeFile(join(source, "build.txt"), "version = 2.0");
  await assert.rejects(saveWorldEdits(await input(), () => {
    assert.fail("Stale packages must not reach verification");
  }), /revalidate changed input/i);
  assert.deepEqual(read().manifest, published);
  const second = await compile("2.0");
  await saveWorldEdits(await input(), async ({ target }) => {
    assert.deepEqual(target, second);
    return receipt("2.0.0");
  });
  assert.deepEqual(read().manifest.target, {
    name: "Coast", version: "2.0.0", artifactHash: second.artifactHash,
  });
  assert.deepEqual(await sidecar(join(world, "working")), readTwld(originalSidecar(["Coast"])));
});

test("permits an explicit same-name artifact and rejects another mod", async t => {
  const { compile, read, input, world } = await setup(t, true);
  const built = await compile("1.2");
  const other = join(world, "Other.tmod");
  await writeFile(other, tmodBytes("Other"));
  await assert.rejects(saveWorldEdits({ ...await input(), artifact: other }, () => {
    assert.fail("A different mod must not reach verification");
  }), /unexpected target/i);
  await saveWorldEdits({ ...await input(), artifact: built.artifact }, async ({ target }) => {
    assert.deepEqual(target, built);
    return receipt("1.2.0");
  });
  assert.equal(read().manifest.target.artifactHash, built.artifactHash);
});

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { readPaths } from "../.pi/lib/game-paths.ts";
import { buildTml, prepare } from "../.pi/lib/tml-build.ts";

const repo = resolve(import.meta.dirname, "..");
const enabled = process.env.TERRA_TEST_WORLD_EDIT_NATIVE === "1";
const pair = ["world.wld", "world.twld"];

test("edits a private native pair, rejects protected cells, and verifies in a fresh loader", {
  skip: !enabled,
  timeout: 600_000,
}, async (t) => {
  const root = await mkdtemp(join(tmpdir(), "tml-edit-test-"));
  if (process.env.TERRA_KEEP_WORLD_EDIT_TEST !== "1")
    t.after(() => rm(root, { recursive: true, force: true }));
  t.diagnostic(root);
  const { tmlDir } = readPaths(repo);
  assert.ok(tmlDir, "Configure the installed loader before running this test");

  const editor = await buildTml({
    tmlDir, sourceDir: join(repo, "tools", "world", "LabEdit"), root: join(root, "editor"),
  });
  const target = await buildTml({
    tmlDir, sourceDir: join(repo, "scripts", "fixtures", "LabEditFixture"), root: join(root, "target"),
  });
  const run = randomUUID();

  async function start(name, from, operations, expectedReport, binary) {
    const ctx = prepare(tmlDir, join(root, name));
    const worlds = join(ctx.save, "Worlds");
    const world = join(worlds, pair[0]);
    const report = join(ctx.root, "report.json");
    await mkdir(worlds);
    await copyFile(target.artifact, join(ctx.mods, "LabEditFixture.tmod"));
    if (operations || binary) await copyFile(editor.artifact, join(ctx.mods, "LabEdit.tmod"));
    await writeFile(join(ctx.mods, "enabled.json"),
      JSON.stringify(operations || binary ? ["LabEditFixture", "LabEdit"] : ["LabEditFixture"]));
    if (from) for (const file of pair) await copyFile(join(from, file), join(worlds, file));
    const args = [
      "-modpath", ctx.mods, "-world", world, "-ip", "127.0.0.1", "-port", "0", "-noupnp",
      "-password", randomUUID(),
    ];
    if (!from) {
      ctx.env.TERRA_WORLD_EDIT_FIXTURE = "seed";
      args.push("-autocreate", "1", "-worldname", "world", "-seed", "4828913");
    } else if (operations || binary) {
      const request = join(ctx.root, "request.json");
      ctx.env.TERRA_WORLD_EDIT_REQUEST = request;
      const patchPath = Buffer.isBuffer(binary) ? join(ctx.root, "patch.bin") : undefined;
      const protectedIndexPath = binary === "protection" ? join(ctx.root, "protection.bin") : undefined;
      if (patchPath) await writeFile(patchPath, binary);
      await writeFile(request, JSON.stringify({
        run, mode: expectedReport ? "verify" : protectedIndexPath ? "protection" : "edit", save: ctx.save, world,
        tmlVersion: editor.version, target: "LabEditFixture", report, operations, expectedReport, patchPath, protectedIndexPath,
      }));
    } else {
      ctx.env.TERRA_WORLD_EDIT_CHECK = report;
    }
    return { worlds, report, root: ctx.root, run: () => ctx.run(args, undefined, 180_000) };
  }

  const source = await start("seed");
  await source.run();
  const original = await Promise.all(pair.map(file => readFile(join(source.worlds, file))));
  const edit = (layer, id, x, y, width = 1, height = 1, amount) =>
    ({ layer, id, x, y, width, height, amount });
  const operations = [
    edit("tile", 1, 152, 152),
    edit("tile", null, 154, 154),
    edit("wall", 2, 154, 154, 2, 2),
    edit("liquid", 4, 156, 152, 1, 1, 125),
  ];

  const rejected = await start("protected", source.worlds,
    [operations[0], edit("wall", null, 160, 155)]);
  await assert.rejects(rejected.run(), /protected/i);
  assert.deepEqual(await Promise.all(pair.map(file => readFile(join(rejected.worlds, file)))), original);

  const entity = await start("protected-entity", source.worlds, [edit("tile", null, 164, 154)]);
  await assert.rejects(entity.run(), /protected/i);

  const unsupported = await start("protected-support", source.worlds, [edit("tile", null, 159, 156)]);
  await assert.rejects(unsupported.run(), /protected/i);

  const applied = await start("edit", source.worlds, operations);
  await applied.run();
  const changes = JSON.parse(await readFile(applied.report, "utf8"));
  assert.deepEqual([changes.tilesChanged, changes.wallsChanged, changes.liquidsChanged], [2, 4, 1]);

  const verify = await start("verify", applied.worlds, operations, applied.report);
  await verify.run();
  assert.equal(JSON.parse(await readFile(verify.report, "utf8")).digest, changes.digest);

  function patch(records) {
    const head = Buffer.alloc(8);
    head.write("TWP1");
    head.writeUInt32LE(records.length, 4);
    return Buffer.concat([head, ...records.map(([x, y, mask, ...fields]) => {
      const point = Buffer.alloc(9);
      point.writeInt32LE(x);
      point.writeInt32LE(y, 4);
      point[8] = mask;
      return Buffer.concat([point, Buffer.from(fields)]);
    })]);
  }
  const binary = patch([
    [152, 152, 1, 1, 0],
    [154, 154, 3, 255, 255, 2, 0],
    [154, 155, 2, 2, 0],
    [155, 154, 2, 2, 0],
    [155, 155, 2, 2, 0],
    [156, 152, 4, 125, 3],
  ]);
  const binaryEdit = await start("binary", source.worlds, undefined, undefined, binary);
  await binaryEdit.run();
  assert.deepEqual(JSON.parse(await readFile(binaryEdit.report, "utf8")), changes);
  const binaryVerify = await start("binary-verify", binaryEdit.worlds, [], binaryEdit.report);
  await binaryVerify.run();

  for (const [name, bytes, error] of [
    ["protected", patch([[152, 152, 1, 1, 0], [160, 155, 2, 0, 0]]), /Protected world cell \(160, 155\)/],
    ["duplicate", patch([[152, 152, 1, 1, 0], [152, 152, 1, 2, 0]]), /increasing/i],
    ["truncated", binary.subarray(0, binary.length - 1), /end of (?:the )?stream/i],
    ["trailing", Buffer.concat([binary, Buffer.alloc(1)]), /Trailing bytes in binary patch/],
  ]) {
    const invalid = await start(`binary-${name}`, source.worlds, undefined, undefined, bytes);
    await assert.rejects(invalid.run(), error);
    assert.deepEqual(await Promise.all(pair.map(file => readFile(join(invalid.worlds, file)))), original);
  }

  const exportIndex = await start("protection", source.worlds, undefined, undefined, "protection");
  await exportIndex.run();
  const protection = await readFile(join(exportIndex.root, "protection.bin"));
  assert.equal(protection.toString("ascii", 0, 4), "TWI1");
  const width = protection.readUInt32LE(4);
  const height = protection.readUInt32LE(8);
  assert.equal(protection.length, 12 + width * height);
  const flags = (x, y) => protection[12 + x * height + y];
  assert.equal(flags(160, 155), 7);
  assert.equal(flags(164, 154), 7);
  assert.equal(flags(159, 156), 1);
  assert.equal(flags(152, 152), 0);
  assert.equal(flags(0, 0), 7);
  assert.deepEqual(await Promise.all(pair.map(file => readFile(join(exportIndex.worlds, file)))), original);

  const independent = await start("independent", applied.worlds);
  await independent.run();
  assert.deepEqual(JSON.parse(await readFile(independent.report, "utf8")), {
    progress: 817,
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
  assert.deepEqual(await Promise.all(pair.map(file => readFile(join(source.worlds, file)))), original);
});

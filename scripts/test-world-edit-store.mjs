import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { sha } from "../.pi/lib/mod-artifacts.ts";
import { saveWorldEdits, readEditProject } from "../tools/world/edit-store.mjs";
import { createViewCache } from "../tools/world/view-cache.mjs";
import { fixtureWorld, height, width, seed } from "./fixtures/world.mjs";

const operations = [{ layer: "tile", id: 1, x: 120, y: 80, width: 1, height: 1 }];
const empty = gzipSync(Buffer.from("0a000000", "hex"));

function writePair(directory, files) {
  mkdirSync(directory, { recursive: true });
  for (const ext of ["wld", "twld"]) writeFileSync(join(directory, "world." + ext), files[ext]);
}

async function fixture(t, sidecar = empty) {
  const dir = mkdtempSync(join(tmpdir(), "edit-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const world = join(dir, "your_mods", "test", "world");
  const manifestPath = join(world, "project.world.json");
  const manifest = { version: 1, width, height, seed,
    working: { wld: "working/world.wld", twld: "working/world.twld" } };
  const files = { wld: fixtureWorld(), twld: sidecar };
  writePair(join(world, "working"), files);
  writePair(join(world, "original"), files);
  manifest.hashes = { wld: sha(join(world, "working/world.wld")), twld: sha(join(world, "working/world.twld")) };
  writeFileSync(manifestPath, JSON.stringify(manifest));
  await createViewCache(world);
  const input = { manifestPath, tmlDir: dir, operations,
    baseRevision: sha(manifestPath).slice(0, 32), changeId: "edit-1" };
  return { input, world, manifest, files, get: path => readFileSync(join(world, path)) };
}

const run = () => ({ verification: { width, height }, timings: {} });

test("publish the verified pair together, refresh view, retain generation hashes", async t => {
  const { input, world, get, files, manifest } = await fixture(t);
  mkdirSync(join(world, "working", "notes"));
  writeFileSync(join(world, "working", "notes", "details.txt"), "working notes");
  writeFileSync(join(world, "working", "world.wld.bak"), files.wld);
  mkdirSync(join(world, "view", "notes"));
  writeFileSync(join(world, "view", "notes", "details.txt"), "view notes");
  const result = await saveWorldEdits(input, async ({ working }) => {
    assert.notEqual(working, join(world, "working"));
    const { readWld, readTwld } = await import("../tools/world/codec.mjs");
    const wld = await readWld(readFileSync(join(working, "world.wld")));
    assert.equal(wld.worldTiles.tiles.getTile(120, 80).blockId, 1);
    assert.deepEqual(await readTwld(readFileSync(join(working, "world.twld"))), {});
    assert.deepEqual(get("working/world.wld"), files.wld);
    writeFileSync(join(world, "working", "new-notes.txt"), "created during verification");
    return run();
  });
  for (const ext of ["wld", "twld"]) assert.deepEqual(get("original/world." + ext), files[ext]);
  const m = JSON.parse(get("project.world.json"));
  assert.deepEqual(m.hashes, manifest.hashes);
  assert.deepEqual(m.workingHashes, result.hashes);
  assert.deepEqual(result.edit, { tiles: 1, walls: 0, liquids: 0 });
  assert.equal(m.lastEditorChangeId, input.changeId);
  assert.equal(JSON.parse(get("view/meta.json")).sha256, result.hashes.wld);
  assert.deepEqual(gunzipSync(Buffer.from(get("view/0.txt").toString(), "base64")), get("working/world.wld"));
  assert.equal(get("working/notes/details.txt").toString(), "working notes");
  assert.equal(get("working/new-notes.txt").toString(), "created during verification");
  assert.deepEqual(get("working/world.wld.bak"), files.wld);
  assert.equal(get("view/notes/details.txt").toString(), "view notes");
});

test("failed reload, incomplete output and concurrent replacement cannot publish", async t => {
  const { input, world, get, files } = await fixture(t);
  const baseline = get("project.world.json");
  const view = get("view/meta.json");
  await assert.rejects(saveWorldEdits(input, () => { throw Error("reload failed"); }), /reload failed/);
  await assert.rejects(saveWorldEdits(input, ({ working }) => {
    rmSync(join(working, "world.twld"));
    return run();
  }), /incomplete working pair/i);
  await assert.rejects(saveWorldEdits(input, ({ working }) => {
    writeFileSync(join(working, "world.twld"), "wrong sidecar");
    return run();
  }), /staged world changed/i);
  for (const ext of ["wld", "twld"]) assert.deepEqual(get("working/world." + ext), files[ext]);
  await assert.rejects(saveWorldEdits(input, () => {
    writeFileSync(join(world, "working/world.twld"), "player");
    return run();
  }), /changed during save/i);
  assert.deepEqual(get("working/world.wld"), files.wld);
  assert.equal(get("working/world.twld").toString(), "player");
  assert.deepEqual(get("project.world.json"), baseline);
  assert.deepEqual(get("view/meta.json"), view);
});

test("reject redirected paths and unexpected mod packages", async t => {
  const { input, manifest } = await fixture(t);
  await assert.rejects(saveWorldEdits({ ...input, artifact: "other.tmod" }, run), /target/i);
  manifest.working.wld = "original/world.wld";
  writeFileSync(input.manifestPath, JSON.stringify(manifest));
  assert.throws(() => readEditProject(input.manifestPath), /working/i);
});

test("a publication error restores both working files and the previous map", async t => {
  const { input, world, get, files } = await fixture(t);
  writeFileSync(join(world, "working", "notes.txt"), "working notes");
  writeFileSync(join(world, "view", "notes.txt"), "view notes");
  const original = get("project.world.json");
  const cacheMeta = get("view/meta.json");
  const cacheChunk = get("view/0.txt");
  const fs = (await import("node:fs")).default;
  const { syncBuiltinESMExports } = await import("node:module");
  const rename = fs.renameSync;
  const fault = t.mock.method(fs, "renameSync", (from, to) => {
    if (to === input.manifestPath) throw Error("publication interrupted");
    rename(from, to);
  });
  syncBuiltinESMExports();
  try {
    await assert.rejects(saveWorldEdits(input, run), /publication interrupted/);
  } finally {
    fault.mock.restore();
    syncBuiltinESMExports();
  }
  for (const ext of ["wld", "twld"]) assert.deepEqual(get("working/world." + ext), files[ext]);
  assert.deepEqual(get("project.world.json"), original);
  assert.deepEqual(get("view/meta.json"), cacheMeta);
  assert.deepEqual(get("view/0.txt"), cacheChunk);
  assert.equal(get("working/notes.txt").toString(), "working notes");
  assert.equal(get("view/notes.txt").toString(), "view notes");
  await createViewCache(world);
});

test("editor saves accept only the matching revision and working hashes and preserve the receipt", async t => {
  const { input, world, get, files } = await fixture(t);
  const unexpected = () => assert.fail("Native verification should not run");
  await assert.rejects(saveWorldEdits({ ...input, baseRevision: "0".repeat(32) }, unexpected), /revision/i);
  writeFileSync(join(world, "working/world.twld"), "later");
  await assert.rejects(saveWorldEdits(input, unexpected), /changed/i);
  writePair(join(world, "working"), files);

  await assert.rejects(saveWorldEdits(input, () => { throw Error("reload failed"); }), /reload failed/);
  assert.equal(JSON.parse(get("project.world.json")).lastEditorChangeId, undefined);
  await saveWorldEdits(input, run);
  assert.equal(JSON.parse(get("project.world.json")).lastEditorChangeId, input.changeId);
  await saveWorldEdits({ manifestPath: input.manifestPath, changeId: input.changeId }, unexpected);
  await assert.rejects(saveWorldEdits({ ...input, changeId: "edit-2" }, unexpected), /revision/i);
});

test("the editor command accepts a spaced project path and validates the staged request", async t => {
  const { input, world, files } = await fixture(t);
  const { default: register } = await import("../.pi/extensions/world-edit.ts");
  const { dirname } = await import("node:path");
  const { existsSync, renameSync } = await import("node:fs");
  const project = dirname(world);
  const projects = dirname(project);
  const cwd = dirname(projects);
  const relocated = join(projects, "My Build");
  renameSync(project, relocated);
  const staged = join(relocated, "world", "changes-good.json");
  const args = "your_mods/My Build/world/project.world.json good";
  let command;
  register({ registerCommand: (_name, value) => { command = value; } });
  const invoke = (argumentsText = args) => command.handler(argumentsText, { cwd });

  await assert.rejects(invoke("your_mods/../world/project.world.json good"), /invalid world edit command/i);
  await assert.rejects(invoke(), /invalid world edit request file/i);
  const data = { version: 1, changeId: "wrong", baseRevision: "0".repeat(32), operations: input.operations };
  writeFileSync(staged, JSON.stringify(data));
  await assert.rejects(invoke(), /invalid world edit request/i);
  data.changeId = "good";
  writeFileSync(staged, JSON.stringify(data));
  await assert.rejects(invoke(), /revision changed/i);
  assert.deepEqual(JSON.parse(readFileSync(staged, "utf8")), data);

  const manifestPath = join(relocated, "world", "project.world.json");
  data.baseRevision = sha(manifestPath).slice(0, 32);
  writeFileSync(staged, JSON.stringify({ ...data, operations: [null] }));
  await assert.rejects(invoke(), /invalid world edit request/i);
  assert.ok(existsSync(staged));
  writeFileSync(staged, JSON.stringify(data));
  await assert.rejects(invoke(), /Missing tModLoader installation/i);
  assert.equal(existsSync(staged), false);
  writeFileSync(staged, JSON.stringify({ ...data, operations: Array(257).fill(operations[0]) }));
  await assert.rejects(invoke(), /Missing tModLoader installation/i);
  assert.equal(existsSync(staged), false);
  writeFileSync(staged, JSON.stringify(data) + " ".repeat(128 * 1024));
  await assert.rejects(invoke(), /Missing tModLoader installation/i);
  assert.equal(existsSync(staged), false);
  assert.equal(JSON.parse(readFileSync(manifestPath, "utf8")).lastEditorChangeId, undefined);
  assert.deepEqual(readFileSync(join(relocated, "world", "working", "world.wld")), files.wld);
});

test("stage tile and liquid changes together and leave the working pair intact if native verification fails", async t => {
  const { input, get, files } = await fixture(t);
  const manifest = get("project.world.json");
  const { readWld } = await import("../tools/world/codec.mjs");
  const liquid = { ...operations[0], layer: "liquid", id: 1 };
  const request = { ...input, operations: [liquid, ...operations] };
  async function verify({ working }) {
    const wld = await readWld(readFileSync(join(working, "world.wld")));
    assert.deepEqual(wld.worldTiles.tiles.getTile(120, 80), { blockId: 1, liquidType: 1, liquidAmount: 255 });
  }
  await assert.rejects(saveWorldEdits(request, async staged => {
    await verify(staged);
    throw Error("reload failed");
  }), /reload failed/);
  for (const ext of ["wld", "twld"]) assert.deepEqual(get("working/world." + ext), files[ext]);
  assert.deepEqual(get("project.world.json"), manifest);
  const { edit } = await saveWorldEdits(request, async staged => {
    await verify(staged);
    return run();
  });
  assert.deepEqual(edit, { tiles: 1, walls: 0, liquids: 1 });
});

test("edit vanilla layers at world edges and framed tiles without clearing the other layers", async t => {
  const { input } = await fixture(t);
  const area = { x: 0, y: 2, width: 1, height: 2 };
  const { readWld } = await import("../tools/world/codec.mjs");
  const { edit } = await saveWorldEdits({ ...input, operations: [
    { ...area, layer: "wall", id: 1 },
    { ...area, layer: "liquid", id: 2, amount: 80 },
    { ...area, y: 3, height: 1, layer: "tile", id: 4 },
  ] }, async ({ working }) => {
    const wld = await readWld(readFileSync(join(working, "world.wld")));
    assert.deepEqual(wld.worldTiles.tiles.getTile(0, 2), { blockId: 4, frameX: 18, wallId: 1, liquidType: 2, liquidAmount: 80 });
    assert.deepEqual(wld.worldTiles.tiles.getTile(0, 3), { blockId: 4, wallId: 1, liquidType: 2, liquidAmount: 80 });
    return run();
  });
  assert.deepEqual(edit, { tiles: 1, walls: 2, liquids: 2 });
});

test("save more than 256 rectangles and a cumulative area above one million cells", async t => {
  const { input } = await fixture(t);
  const { readWld } = await import("../tools/world/codec.mjs");
  const area = { x: 100, y: 80, width: 64, height: 64, layer: "wall" };
  const request = { ...input, operations: Array.from({ length: 257 }, (_, i) => ({ ...area, id: (i % 2) + 1 })) };
  const { edit } = await saveWorldEdits(request, async ({ working }) => {
    const wld = await readWld(readFileSync(join(working, "world.wld")));
    assert.deepEqual(wld.worldTiles.tiles.getTile(163, 143), { wallId: 1 });
    return run();
  });
  assert.deepEqual(edit, { tiles: 0, walls: 4096, liquids: 0 });
});

test("edit the vanilla layer at mod tile, wall and entity locations and preserve the sidecar bytes", async t => {
  const tag = (type, name, payload) => Buffer.concat([
    Buffer.from([type, 0, name.length]), Buffer.from(name, "ascii"), payload,
  ]);
  const list = (name, ...entries) => tag(9, name, Buffer.concat([
    Buffer.from([10, 0, 0, 0, entries.length]), ...entries,
  ]));
  const bytes = (name, data) => {
    const length = Buffer.alloc(4);
    length.writeInt32BE(data.byteLength);
    return tag(7, name, Buffer.concat([length, data]));
  };
  const compound = (name, ...fields) => tag(10, name, Buffer.concat([...fields, Buffer.from([0])]));
  const tile = Buffer.alloc(width * height * 2 + 5);
  const wall = Buffer.alloc(width * height * 2 + 1);
  tile.writeUInt16LE(699, 2 * (120 * height + 80));
  wall.writeUInt16LE(350, 2 * (125 * height + 80));
  const sidecar = gzipSync(compound("",
    compound("tiles",
      bytes("tileData", tile),
      list("tileMap", Buffer.from("02000576616c756502bb0100066672616d65640100", "hex")),
      bytes("wallData", wall),
      list("wallMap", Buffer.from("02000576616c7565015e00", "hex")),
    ),
    list("tileEntities", Buffer.from("0200015800c802000159005000", "hex")),
  ), { level: 1 });
  const { input, get } = await fixture(t, sidecar);
  const { readWld } = await import("../tools/world/codec.mjs");
  const { edit } = await saveWorldEdits({ ...input, operations: [
    { ...operations[0], height: 2 },
    { ...operations[0], x: 125, layer: "wall" },
    { ...operations[0], x: 200 },
  ] }, async ({ working }) => {
    const wld = await readWld(readFileSync(join(working, "world.wld")));
    const { tiles } = wld.worldTiles;
    assert.equal(tiles.getTile(120, 80).blockId, 1);
    assert.equal(tiles.getTile(120, 81).blockId, 1);
    assert.equal(tiles.getTile(125, 80).wallId, 1);
    assert.equal(tiles.getTile(200, 80).blockId, 1);
    assert.deepEqual(readFileSync(join(working, "world.twld")), sidecar);
    return run();
  });
  assert.deepEqual(edit, { tiles: 3, walls: 1, liquids: 0 });
  assert.deepEqual(get("working/world.twld"), sidecar);
});

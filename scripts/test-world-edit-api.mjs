import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import test from "node:test";
import { gzipSync } from "node:zlib";
import * as api from "../tools/world/edit.mjs";
import * as area from "../tools/world/examples/inspect-area.mjs";
import { tmodBytes } from "./fixtures/tmod.mjs";
import { fixtureWorld, height, width, seed } from "./fixtures/world.mjs";

const editorUrl = new URL("../tools/world/edit-store.mjs", import.meta.url).href;
let validate;
const key = Symbol.for("test-world-edit-api.validate");
globalThis[key] = args => validate(args);
const nativeUrl = "data:text/javascript," + encodeURIComponent(
  'export const validateWorldPair = globalThis[Symbol.for("test-world-edit-api.validate")];',
);
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "./edit-native.ts" && context.parentURL === editorUrl) {
      return { url: nativeUrl, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
test.after(() => {
  hooks.deregister();
  delete globalThis[key];
});

const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const receipt = { verification: { width, height }, timings: {} };

async function setup(t, sidecar = "0a00000800046e616d6500044c616b6500") {
  const directory = await mkdtemp(join(tmpdir(), "world-edit-api-"));
  const path = join(directory, "your_mods", "river", "world");
  const manifest = join(path, "project.world.json");
  const files = { wld: fixtureWorld(), twld: gzipSync(Buffer.from(sidecar, "hex")) };
  const metadata = {
    version: 1, seed, width, height, tmlVersion: "test",
    hashes: Object.fromEntries(Object.entries(files).map(([key, bytes]) => [key, hash(bytes)])),
    working: { wld: "working/world.wld", twld: "working/world.twld" },
  };
  t.after(() => rm(directory, { recursive: true, force: true }));
  await Promise.all(["working", "original"].map(async dir => {
    await mkdir(join(path, dir), { recursive: true });
    await Promise.all(Object.entries(files).map(([ext, bytes]) => writeFile(join(path, dir, "world." + ext), bytes)));
  }));
  await writeFile(manifest, JSON.stringify(metadata));
  return { path, directory, metadata, manifest, files };
}

test("open and save expose only the raw pair and preserve changes through publication", async t => {
  assert.deepEqual(Object.keys(api), ["open", "save"]);
  const { path, directory, manifest, files } = await setup(t);
  const tmlDir = join(directory, "tModLoader");
  const world = await api.open(relative(process.cwd(), manifest), { tmlDir });
  assert.deepEqual(Object.keys(world), ["wld", "twld"]);
  const tiles = world.wld.worldTiles.tiles;
  assert.deepEqual(tiles.getTile(0, 1), { wallId: 1, liquidType: 1, liquidAmount: 96 });
  tiles.setTile(0, 1, { ...tiles.getTile(0, 1), liquidType: 2, liquidAmount: 57 });
  tiles.setTile(1, 1, { blockId: 0, wallId: 4, wireRed: true });
  world.twld.name = "River";
  assert.deepEqual(await readFile(join(path, "working/world.wld")), files.wld);
  validate = async args => {
    assert.equal(args.tmlDir, tmlDir);
    assert.equal(args.tmlVersion, undefined);
    assert.equal(dirname(args.working), join(path, ".world-edit"));
    assert.deepEqual(await readFile(join(path, "working/world.twld")), files.twld);
    return receipt;
  };
  const log = t.mock.method(console, "log", () => {});
  const result = await api.save(world);
  assert.equal(result.editorLink, "[Open in World Editor](your_mods/river/world/project.world.json)");
  assert.deepEqual(log.mock.calls.map(c => c.arguments), [[result.editorLink]]);
  assert.deepEqual(result.verification, receipt.verification);
  assert.deepEqual(JSON.parse(await readFile(manifest)).workingHashes, result.hashes);
  const saved = await api.open(manifest);
  assert.equal(saved.twld.name, "River");
  assert.deepEqual(saved.wld.worldTiles.tiles.getTile(0, 1), { wallId: 1, liquidType: 2, liquidAmount: 57 });
  assert.deepEqual(saved.wld.worldTiles.tiles.getTile(1, 1), { blockId: 0, wallId: 4, wireRed: true });
  for (const ext of ["wld", "twld"]) assert.deepEqual(await readFile(join(path, "original/world." + ext)), files[ext]);
});

test("rejects unbound inputs, changed manifests, and changed working files", async t => {
  const { path, manifest, metadata, files } = await setup(t);
  validate = () => assert.fail("Native verification should not run");
  await assert.rejects(api.open(join(path, "working/world.wld")), /manifest|project/i);
  await assert.rejects(api.save({ wld: {}, twld: {} }), /open/i);
  const world = await api.open(manifest);
  await writeFile(manifest, JSON.stringify({ ...metadata, seed: "different" }));
  await assert.rejects(api.open(manifest), /manifest/i);
  await assert.rejects(api.save(world), /revision/i);
  await writeFile(manifest, JSON.stringify(metadata));
  await writeFile(join(path, "working/world.twld"), Buffer.from([0]));
  await assert.rejects(api.open(manifest), /changed/i);
  await assert.rejects(api.save(world), /changed/i);
  await writeFile(join(path, "working/world.twld"), files.twld);
});

test("failed verification can be retried and concurrent saves are rejected", async t => {
  const { manifest, path, directory, files } = await setup(t);
  const world = await api.open(manifest, { tmlDir: directory });
  const reached = Promise.withResolvers();
  const finish = Promise.withResolvers();
  validate = () => {
    reached.resolve();
    return finish.promise;
  };
  world.twld.name = "Changed";
  const log = t.mock.method(console, "log", () => {});
  const pending = api.save(world);
  const failure = assert.rejects(pending, /native verification failed/i);
  await Promise.race([reached.promise, pending]);
  await assert.rejects(api.save(world), /saving/i);
  finish.reject(new Error("Native verification failed"));
  await failure;
  assert.equal(log.mock.callCount(), 0);
  assert.deepEqual(await readFile(join(path, "working/world.wld")), files.wld);
  assert.deepEqual(await readFile(join(path, "working/world.twld")), files.twld);
  validate = () => receipt;
  await api.save(world);
  world.twld.name = "Saved again";
  const next = await api.save(world);
  assert.equal((await api.open(manifest)).twld.name, "Saved again");
  assert.deepEqual(JSON.parse(await readFile(manifest)).workingHashes, next.hashes);
  assert.equal(log.mock.callCount(), 2);
});

test("a repeat save rejects an external revision published immediately after its own", async t => {
  const { manifest } = await setup(t);
  const world = await api.open(manifest, { tmlDir: "unused" });
  world.twld.name = "First";
  validate = () => receipt;
  t.mock.method(console, "log", () => {});
  const fs = (await import("node:fs")).default;
  const { syncBuiltinESMExports } = await import("node:module");
  const rename = fs.renameSync;
  const fault = t.mock.method(fs, "renameSync", (from, to) => {
    rename(from, to);
    if (to === manifest) {
      const published = JSON.parse(fs.readFileSync(manifest, "utf8"));
      fs.writeFileSync(manifest, JSON.stringify({ ...published, externalNote: "New revision" }));
    }
  });
  syncBuiltinESMExports();
  try {
    await api.save(world);
  } finally {
    fault.mock.restore();
    syncBuiltinESMExports();
  }
  world.twld.name = "Second";
  validate = () => assert.fail("Native verification should not run");
  await assert.rejects(api.save(world), /revision/i);
  assert.equal(JSON.parse(await readFile(manifest)).externalNote, "New revision");
  assert.equal((await api.open(manifest)).twld.name, "First");
});

test("opening with mod true associates the supplied package on a verified save", async t => {
  const { directory, manifest } = await setup(t, "0a00000a000730686561646572090008757365644d6f647308000000000000");
  const artifact = join(directory, "River.tmod");
  const bytes = tmodBytes("River");
  await writeFile(artifact, bytes);
  const world = await api.open(manifest, { tmlDir: directory, mod: true, artifact });
  t.mock.method(console, "log", () => {});
  validate = () => { throw Error("native verification failed"); };
  await assert.rejects(api.save(world), /native verification failed/);
  assert.equal(JSON.parse(await readFile(manifest)).target, undefined);
  validate = ({ target }) => {
    assert.equal(target.artifact, artifact);
    assert.equal(target.name, "River");
    return { ...receipt, verification: { ...receipt.verification, tmlVersion: "1.0.0", targetVersion: "2.0.0" } };
  };
  await api.save(world);
  const published = JSON.parse(await readFile(manifest));
  assert.deepEqual(published.target, { name: "River", version: "2.0.0", artifactHash: hash(bytes) });
  assert.equal(published.tmlVersion, "1.0.0");
  assert.deepEqual((await api.open(manifest)).twld["0header"].usedMods, ["River"]);
  world.wld.worldTiles.tiles.setTile(120, 80, { blockId: 1 });
  await api.save(world);
  const reopened = await api.open(manifest);
  assert.deepEqual(reopened.twld["0header"].usedMods, ["River"]);
  assert.equal(reopened.wld.worldTiles.tiles.getTile(120, 80).blockId, 1);
});

test("saving one selected world preserves its sibling and the legacy world", async t => {
  const { path, directory, manifest } = await setup(t);
  const first = "worlds/3c73a2c1-2b3e-4150-b26c-b91ef4931a96";
  const other = "worlds/aba7f190-4225-4f49-a4a0-462e67a2fdef";
  const file = id => join(dirname(path), id, "project.world.json");
  for (const id of [first, other]) await cp(path, dirname(file(id)), { recursive: true });
  const world = await api.open(file(first), { tmlDir: join(directory, "tModLoader") });
  world.twld.name = "Changed";
  validate = async () => receipt;
  const result = await api.save(world);
  assert.equal(result.editorLink, `[Open in World Editor](your_mods/river/${first}/project.world.json)`);
  assert.equal((await api.open(file(first))).twld.name, "Changed");
  for (const untouched of [file(other), manifest]) {
    assert.equal((await api.open(untouched)).twld.name, "Lake");
    assert.equal(JSON.parse(await readFile(untouched)).workingHashes, undefined);
  }
});

test("mod tiles and walls survive edits independently, including new mapping records", async t => {
  const { manifest, directory } = await setup(t, "0a00000a000574696c65730000");
  const options = { tmlDir: directory };
  const world = await api.open(manifest, options);
  validate = () => receipt;
  const seat = { name: "Studio/Seat", frameX: 54, frameY: 18, color: 9 };
  const wall = { name: "Other/Paper", color: 7 };
  world.modTiles.set("1,2", seat);
  world.modWalls.set("1,2", wall);
  world.modTiles.set("2,1", { name: "Other/Stone", color: 5 });
  await api.save(world);
  const reopened = await api.open(manifest, options);
  assert.deepEqual(reopened.modTiles.get("1,2"), seat);
  assert.deepEqual(reopened.modWalls.get("1,2"), wall);
  const offset = (height + 2) * 2;
  const data = Buffer.from(reopened.twld.tiles.tileData);
  assert.equal(data.readUInt16LE(offset), reopened.twld.tiles.tileMap.find(e => e.name === "Seat").value);
  assert.deepEqual([...data.subarray(offset + 2, offset + 7)], [9,54,0,18,0]);
  reopened.modTiles.get("1,2").frameX = -18;
  await api.save(reopened);
  assert.equal((await api.open(manifest, options)).modTiles.get("1,2").frameX, -18);
  reopened.modTiles.set("1,2", { name: "Other/Stone", color: 1 });
  await api.save(reopened);
  const changed = await api.open(manifest, options);
  assert.deepEqual(changed.modTiles.get("1,2"), { name: "Other/Stone", color: 1 });
  assert.deepEqual(changed.modWalls.get("1,2"), wall);
  changed.modTiles.delete("1,2");
  changed.modWalls.delete("1,2");
  await api.save(changed);
  const final = await api.open(manifest, options);
  assert.deepEqual([...final.modTiles], [["2,1", { name: "Other/Stone", color: 5 }]]);
  assert.equal(final.modWalls.size, 0);
});

test("binding a project preserves other mod names across repeated saves", async t => {
  const { directory, manifest } = await setup(t, "0a00000a000730686561646572090008757365644d6f6473080000000100054f746865720000");
  const artifact = join(directory, "River.tmod");
  await writeFile(artifact, tmodBytes("River"));
  const world = await api.open(manifest, { tmlDir: directory, artifact, mod: true });
  validate = () => ({ ...receipt, verification: { ...receipt.verification, targetVersion: "1" } });
  await api.save(world);
  await api.save(world);
  assert.deepEqual((await api.open(manifest)).twld["0header"].usedMods, ["Other", "River"]);
});

test("an existing unframed mapping accepts frames after rebuilding the tile", async t => {
  const { manifest, directory, path } = await setup(t, "0a00000a000574696c65730000");
  const options = { tmlDir: directory };
  const world = await api.open(manifest, options);
  validate = () => receipt;
  const tile = { name: "River/Seat", color: 0 };
  world.modTiles.set("0,0", tile);
  await api.save(world);
  world.modTiles.set("0,1", { ...tile, frameX: 0, frameY: 18 });
  await api.save(world);
  const stored = join(path, "working/world.twld");
  const before = await readFile(stored);
  const next = await api.open(manifest, options);
  assert.equal(next.modTiles.get("0,1").frameY, 18);
  assert.equal(next.modTiles.get("0,0").frameX, 0);
  assert.equal(next.modWalls.size, 0);
  await api.save(next);
  assert.deepEqual(await readFile(stored), before);
});

function inspectArea(input) {
  return JSON.parse(execFileSync(process.execPath, [
    "tools/world/examples/inspect-area.mjs", input, "0", "0", "2", "2",
  ], { encoding: "utf8", stdio: "pipe" }));
}

test("inspect-area reads candidate and selected pairs without counting hidden layers twice", async t => {
  const { directory, manifest, path } = await setup(t, "0a00000a000574696c65730000");
  const world = await api.open(manifest, { tmlDir: directory });
  validate = () => receipt;
  world.modTiles.set("0,0", { name: "River/Seat", frameX: 0, frameY: 0 });
  world.modTiles.set("1,1", { name: "Other/Seat" });
  world.modTiles.set("2,0", { name: "Outside/Test" });
  world.modWalls.set("0,1", { name: "River/Wall" });
  world.wld.worldTiles.tiles.setTile(1, 0, { blockId: 1, wallId: 1 });
  await api.save(world);
  const dir = join(path, "working");
  const pair = () => Promise.all([manifest, join(dir, "world.wld"), join(dir, "world.twld")].map(async p => hash(await readFile(p))));
  const before = await pair();
  const vanilla = inspectArea(join(dir, "world.wld"));
  assert.equal(vanilla.coverage.moddedTiles, false);
  assert.equal(vanilla.emptyTiles, 2);
  const mixed = inspectArea(manifest);
  assert.deepEqual(inspectArea(dir), mixed);
  for (const input of [dir, manifest, join(dir, "world.wld")]) {
    const source = await area.readAreaSource(input);
    const result = area.inspectArea(source, { x: 0, y: 0, width: 2, height: 2 });
    assert.deepEqual(result, input.endsWith(".wld") ? vanilla : mixed);
  }
  assert.deepEqual(mixed.coverage, { vanilla: true, moddedTiles: true, moddedWalls: true, moddedItems: false });
  assert.equal(mixed.emptyTiles, 1);
  assert.equal(mixed.distinctBlockIds, 3);
  assert.deepEqual(mixed.blocks.map(b => b.name).sort(), ["Other/Seat", "River/Seat", "Stone"]);
  assert.deepEqual(mixed.blocks.map(b => b.id), [1, null, null]);
  assert.deepEqual(mixed.walls, [
    { id: 1, name: "Stone", housing: true, count: 1 },
    { id: null, name: "River/Wall", housing: null, count: 1 },
  ]);
  assert.deepEqual(mixed.liquids, vanilla.liquids);
  assert.deepEqual(await pair(), before);
});

test("inspect-area distinguishes a missing candidate sidecar from a corrupt one", async t => {
  const { directory, files } = await setup(t);
  const wld = join(directory, "world.wld");
  await writeFile(wld, files.wld);
  assert.deepEqual(inspectArea(directory), inspectArea(wld));
  await writeFile(join(directory, "world.twld"), "invalid");
  assert.throws(() => inspectArea(directory), /Invalid TWLD/);
});

test("furniture warnings reach the script and do not prevent publication", async t => {
  const { directory, manifest } = await setup(t);
  const world = await api.open(manifest, { tmlDir: directory });
  const warnings = ["Missing weapon rack tile entity at (20, 40)", "Missing dresser chest at (31, 28)"];
  validate = () => ({ verification: { width, height, warnings }, timings: {} });
  const log = t.mock.method(console, "warn", () => {});
  world.twld.name = "Saved";
  const saved = await api.save(world);
  assert.deepEqual(saved.verification.warnings, warnings);
  assert.deepEqual(log.mock.calls.map(c => c.arguments[0]), warnings.map(w => "WARN: " + w));
  assert.equal((await api.open(manifest)).twld.name, "Saved");
});

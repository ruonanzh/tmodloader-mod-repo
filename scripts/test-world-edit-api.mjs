import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import test from "node:test";
import { gzipSync } from "node:zlib";
import * as api from "../tools/world/edit.mjs";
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

async function setup(t) {
  const directory = await mkdtemp(join(tmpdir(), "world-edit-api-"));
  const path = join(directory, "your_mods", "river", "world");
  const manifest = join(path, "project.world.json");
  const files = { wld: fixtureWorld(), twld: gzipSync(Buffer.from("0a00000800046e616d6500044c616b6500", "hex")) };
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
    assert.equal(args.tmlVersion, "test");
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
  await assert.rejects(api.save(world), /saved/i);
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

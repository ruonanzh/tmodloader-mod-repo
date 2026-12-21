import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import test from "node:test";
import { openWorldEditor } from "../tools/world/edit.mjs";
import { readEditProject } from "../tools/world/edit-store.mjs";
import { fixtureWorld, height, width, seed } from "./fixtures/world.mjs";

const editorUrl = new URL("../tools/world/edit.mjs", import.meta.url).href;
const storeKey = Symbol.for("test-world-edit-api.store");
const saveHandlers = new Map();
globalThis[storeKey] = {
  readEditProject,
  saveWorldEdits: (input) => saveHandlers.get(input.manifestPath)(input),
};
const storeUrl = `data:text/javascript,${encodeURIComponent(`
  export const { readEditProject, saveWorldEdits } = globalThis[Symbol.for("test-world-edit-api.store")];
`)}`;
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "./edit-store.mjs" && context.parentURL === editorUrl) {
      return { url: storeUrl, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
test.after(() => {
  hooks.deregister();
  delete globalThis[storeKey];
});

async function setup(t, save) {
  const directory = await mkdtemp(join(tmpdir(), "world-edit-api-"));
  const worldPath = join(directory, "your_mods", "river", "world");
  const manifestPath = join(worldPath, "project.world.json");
  const workingPath = join(worldPath, "working", "world.wld");
  saveHandlers.set(manifestPath, save);
  t.after(async () => {
    saveHandlers.delete(manifestPath);
    await rm(directory, { recursive: true, force: true });
  });
  await mkdir(dirname(workingPath), { recursive: true });
  await writeFile(manifestPath, JSON.stringify({ version: 1, seed, width, height, working: { wld: "working/world.wld", twld: "working/world.twld" } }));
  await writeFile(join(dirname(workingPath), "world.twld"), "Opaque sidecar");
  const bytes = fixtureWorld();
  await writeFile(workingPath, bytes);
  return { directory, manifestPath, workingPath, bytes };
}

test("batches edits in call order and uses the working save as its read snapshot", async (t) => {
  const calls = [];
  const result = { edit: { total: 5 }, verification: { verified: true } };
  const { directory, manifestPath, workingPath, bytes } = await setup(t, async (input) => {
    calls.push(input);
    return result;
  });
  const tmlDir = join(directory, "tModLoader");
  const artifact = join(directory, "River.tmod");
  const edit = await openWorldEditor(relative(process.cwd(), manifestPath), { tmlDir, artifact });
  const { world, getTile } = edit;
  assert.deepEqual([world.width, world.height], [width, height]);
  assert.deepEqual(getTile(0, 0), { blockId: 0 });
  assert.deepEqual(getTile(1, 1), {});

  edit.setTile(1, 1, "Dirt");
  edit.clearTile(2, 1);
  edit.setWall(2, 2, "Wood");
  edit.clearWall(2, 3);
  edit.setLiquid(3, 2, 4, 67);
  edit.fill("tile", 1, 1, 1, 3, 2);
  edit.fill("liquid", 1, 3, 4, 2, 2);
  edit.clear("liquid", 3, 4, 2, 1);
  assert.deepEqual(calls, []);
  assert.deepEqual(getTile(1, 1), {});
  assert.deepEqual(await readFile(workingPath), bytes);

  assert.strictEqual(await edit.save(), result);
  assert.deepEqual(calls, [{
    manifestPath, tmlDir, artifact,
    operations: [
      { layer: "tile", id: 0, x: 1, y: 1, width: 1, height: 1 },
      { layer: "tile", id: null, x: 2, y: 1, width: 1, height: 1 },
      { layer: "wall", id: 4, x: 2, y: 2, width: 1, height: 1 },
      { layer: "wall", id: null, x: 2, y: 3, width: 1, height: 1 },
      { layer: "liquid", id: 4, x: 3, y: 2, width: 1, height: 1, amount: 67 },
      { layer: "tile", id: 1, x: 1, y: 1, width: 3, height: 2 },
      { layer: "liquid", id: 1, x: 3, y: 4, width: 2, height: 2, amount: 255 },
      { layer: "liquid", id: null, x: 3, y: 4, width: 2, height: 1 },
    ],
  }]);
  assert.deepEqual(getTile(1, 1), {});
  assert.throws(() => edit.clearTile(1, 1), /already saved/i);
  await assert.rejects(edit.save(), /already saved/i);
});

test("rejects invalid coordinates, rectangles, layers, IDs, and liquid amounts before saving", async (t) => {
  const { manifestPath } = await setup(t, () => assert.fail("Empty or invalid edits reached the store"));
  const edit = await openWorldEditor(manifestPath);
  for (const [x, y] of [[-1, 2], [1, -1], [0, 2], [1, 0], [width, 2], [1, height], [1.5, 2], [1, NaN], [Infinity, 2]]) {
    assert.throws(() => edit.setTile(x, y, "Dirt"), /bounds|rectangle/i);
  }
  for (const [x, y, w, h] of [[1, 1, 0, 1], [1, 1, 1, -1], [1, 1, 1, 1.5], [width - 2, 3, 2, 1], [1, height - 2, 1, 2], [1, 2, Number.MAX_SAFE_INTEGER, 2]]) {
    assert.throws(() => edit.clear("tile", x, y, w, h), /bounds|rectangle/i);
  }
  for (const layer of ["tiles", "constructor", null]) {
    assert.throws(() => edit.clear(layer, 1, 1, 1, 1), /layer/i);
  }
  for (const id of [null, -1, 999999, "0", "MissingTile", "constructor"]) {
    assert.throws(() => edit.setTile(1, 1, id), /tile ID or key/i);
  }
  for (const id of [null, 0, 999999, "MissingWall", "__proto__"]) {
    assert.throws(() => edit.setWall(1, 1, id), /wall ID or key/i);
  }
  for (const id of [null, 0, 5, "1", "Water", 1.5]) {
    assert.throws(() => edit.setLiquid(1, 1, id, 255), /liquid ID/i);
  }
  for (const amount of [undefined, 0, 256, 1.5, NaN, "255"]) {
    assert.throws(() => edit.setLiquid(1, 1, 1, amount), /liquid amount/i);
  }
  assert.throws(() => edit.fill("tile", 0, 1, 1, 1, 1, 255), /amount/i);
  await assert.rejects(edit.save(), /no world edits/i);
});

test("allows a retry after a failed save and blocks changes during a save", async (t) => {
  const calls = [];
  const task = Promise.withResolvers();
  const { manifestPath } = await setup(t, async (input) => {
    calls.push(input.operations);
    if (calls.length === 1) return task.promise;
    return { hashes: {} };
  });
  const edit = await openWorldEditor(manifestPath);
  edit.clear("wall", width - 3, height - 3, 2, 2);
  const pending = edit.save();
  await assert.rejects(edit.save(), /saving/i);
  assert.throws(() => edit.clearTile(1, 1), /saving/i);
  task.reject(new Error("Native verification failed"));
  await assert.rejects(pending, /native verification failed/i);
  assert.deepEqual(await edit.save(), { hashes: {} });
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0], calls[1]);
});

test("rejects a manifest pointing at a different world's working pair", async t => {
  const { manifestPath } = await setup(t);
  const m = JSON.parse(await readFile(manifestPath));
  for (const info of [{ seed: "different" }, { width: width + 1 }, { height: height + 1 }]) {
    await writeFile(manifestPath, JSON.stringify({ ...m, ...info }));
    await assert.rejects(openWorldEditor(manifestPath), /manifest/i);
  }
});

import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import test from "node:test";
import { openWorld } from "../tools/world/edit.mjs";
import { readEditProject } from "../tools/world/edit-store.mjs";
import { fixtureWorld, height, width, seed } from "./fixtures/world.mjs";

const editorUrl = new URL("../tools/world/edit.mjs", import.meta.url).href;
const storeKey = Symbol.for("test-world-edit-api.store");
const saveHandlers = new Map();
const protection = new Map();
globalThis[storeKey] = {
  readEditProject,
  readProtectedIndex: ({ manifestPath }) => protection.get(manifestPath),
  saveWorldEdits: (input) => saveHandlers.get(input.manifestPath)(input),
};
const storeUrl = `data:text/javascript,${encodeURIComponent(`
  export const { readEditProject, readProtectedIndex, saveWorldEdits } = globalThis[Symbol.for("test-world-edit-api.store")];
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
    protection.delete(manifestPath);
    await rm(directory, { recursive: true, force: true });
  });
  await mkdir(dirname(workingPath), { recursive: true });
  await writeFile(manifestPath, JSON.stringify({ version: 1, seed, width, height, working: { wld: "working/world.wld", twld: "working/world.twld" } }));
  await writeFile(join(dirname(workingPath), "world.twld"), "Opaque sidecar");
  const bytes = fixtureWorld();
  await writeFile(workingPath, bytes);
  return { directory, manifestPath, workingPath, bytes };
}

test("reads staged changes and streams final changed cells once in coordinate order", async (t) => {
  const calls = [];
  const result = { edit: { total: 5 }, verification: { verified: true } };
  const { directory, manifestPath, workingPath, bytes } = await setup(t, async ({ patch, ...input }) => {
    calls.push({ ...input, count: patch.count, cells: [...patch] });
    return result;
  });
  const tmlDir = join(directory, "tModLoader");
  const artifact = join(directory, "River.tmod");
  const edit = await openWorld(relative(process.cwd(), manifestPath), { tmlDir, artifact });
  assert.deepEqual([edit.width, edit.height], [width, height]);
  assert.deepEqual(edit.getTile(0, 0), { blockId: 0 });
  assert.deepEqual(edit.getTile(1, 1), {});

  edit.setTile(1, 1, { blockId: 0, wallId: 4 });
  assert.deepEqual(edit.getTile(1, 1), { blockId: 0, wallId: 4 });
  edit.setTile(1, 1, { blockId: null });
  assert.deepEqual(edit.getTile(1, 1), { wallId: 4 });
  edit.setTile(3, 4, { liquidType: 4, liquidAmount: 67 });
  edit.setTile(3, 4, { liquidAmount: 80 });
  edit.fill("tile", "Stone", 2, 1, 2, 1);
  edit.clear("tile", 3, 1, 1, 1);
  assert.deepEqual(edit.getTile(3, 4), { liquidType: 4, liquidAmount: 80 });
  assert.deepEqual(calls, []);
  assert.deepEqual(await readFile(workingPath), bytes);

  assert.strictEqual(await edit.save(), result);
  assert.deepEqual(calls, [{
    manifestPath, tmlDir, artifact, baseRevision: readEditProject(manifestPath).revision, signal: undefined,
    count: 3,
    cells: [
      { x: 1, y: 1, wallId: 4 },
      { x: 2, y: 1, blockId: 1 },
      { x: 3, y: 4, liquidType: 4, liquidAmount: 80 },
    ],
  }]);
  assert.throws(() => edit.clear("tile", 1, 1, 1, 1), /already saved/i);
  await assert.rejects(edit.save(), /already saved/i);
});

test("rejects invalid patches before changing any cells", async (t) => {
  const { manifestPath } = await setup(t, () => assert.fail("Empty or invalid edits reached the store"));
  const edit = await openWorld(manifestPath);
  for (const [x, y] of [[-1, 2], [1, -1], [0, 2], [1, 0], [width, 2], [1, height], [1.5, 2], [1, NaN], [Infinity, 2]]) {
    assert.throws(() => edit.setTile(x, y, { blockId: 0 }), /bounds|rectangle/i);
  }
  for (const [x, y, w, h] of [[1, 1, 0, 1], [1, 1, 1, -1], [1, 1, 1, 1.5], [width - 2, 3, 2, 1], [1, height - 2, 1, 2], [1, 2, Number.MAX_SAFE_INTEGER, 2]]) {
    assert.throws(() => edit.clear("tile", x, y, w, h), /bounds|rectangle/i);
  }
  for (const patch of [null, [], "Dirt", { slope: 2 }, { blockId: undefined }, { wallId: 0 },
    { blockId: 999999 }, { liquidType: -2 }, { liquidAmount: 256 }, { liquidType: 1 },
    { blockId: 0, liquidType: null, liquidAmount: 7 }]) {
    assert.throws(() => edit.setTile(1, 1, patch));
  }
  assert.throws(() => edit.setTile(1, 1, { slope: 2 }), /slope/);
  assert.throws(() => edit.fill("tile", 0, 1, 1, 1, 1, 255), /amount/i);
  assert.deepEqual(edit.getTile(1, 1), {});
  await assert.rejects(edit.save(), /no world edits/i);
});

test("queries native and vanilla protection before staging changes", async (t) => {
  const { manifestPath } = await setup(t);
  const vanilla = await openWorld(manifestPath);
  assert.equal(vanilla.canEdit(0, 1, "tile"), false);
  assert.equal(vanilla.canEdit(1, 1, "tile"), true);
  const masks = new Uint8Array(width * height);
  masks[2 * height + 1] = 1 | 4;
  protection.set(manifestPath, masks);
  const native = await openWorld(manifestPath, { nativeProtection: true });
  assert.equal(native.canEdit(2, 1, "tile"), false);
  assert.equal(native.canEdit(2, 1, "wall"), true);
  assert.equal(native.canEdit(2, 1, "liquid"), false);
  assert.throws(() => native.fill("tile", 0, 1, 1, 2, 1), /protected tile/i);
  assert.deepEqual(native.getTile(1, 1), {});
});

test("allows a retry after a failed save and blocks changes during a save", async (t) => {
  const calls = [];
  const task = Promise.withResolvers();
  const { manifestPath } = await setup(t, async (input) => {
    calls.push([...input.patch]);
    if (calls.length === 1) return task.promise;
    return { hashes: {} };
  });
  const edit = await openWorld(manifestPath);
  edit.fill("wall", 4, width - 3, height - 3, 2, 2);
  const pending = edit.save();
  await assert.rejects(edit.save(), /saving/i);
  assert.throws(() => edit.setTile(1, 1, { blockId: null }), /saving/i);
  task.reject(new Error("Native verification failed"));
  await assert.rejects(pending, /native verification failed/i);
  assert.deepEqual(await edit.save(), { hashes: {} });
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0], calls[1]);
});

test("rejects a manifest pointing at a different world's working pair", async (t) => {
  const { manifestPath } = await setup(t);
  const m = JSON.parse(await readFile(manifestPath));
  for (const info of [{ seed: "different" }, { width: width + 1 }, { height: height + 1 }]) {
    await writeFile(manifestPath, JSON.stringify({ ...m, ...info }));
    await assert.rejects(openWorld(manifestPath), /manifest/i);
  }
});

test("streams a large rectangle and repeated cell edits without rectangle budgets", async (t) => {
  const area = 1010 * 1000;
  const { manifestPath } = await setup(t, ({ patch }) => {
    assert.equal(patch.count, area);
    let n = 0;
    for (const cell of patch) {
      const first = n === 0;
      assert.equal(cell.x, 20 + Math.floor(n / 1000));
      assert.equal(cell.y, 20 + (n % 1000));
      assert.equal(cell.blockId, first ? 0 : 1);
      n++;
    }
    assert.equal(n, area);
    return { verified: true };
  });
  const world = await openWorld(manifestPath);
  world.fill("tile", "Stone", 20, 20, 1010, 1000);
  for (let i = 0; i < 500; i++) world.setTile(20, 20, { blockId: i % 2 });
  world.setTile(20, 20, { blockId: 0 });
  assert.deepEqual(await world.save(), { verified: true });
});

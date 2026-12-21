import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { saveWorldEdits, readEditProject } from "../tools/world/edit-store.mjs";
import { createViewCache } from "../tools/world/view-cache.mjs";

async function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "edit-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const world = join(dir, "your_mods", "test", "world");
  const manifestPath = join(world, "project.world.json");
  const manifest = { version: 1, width: 4200, height: 1200, seed: "1",
    working: { wld: "working/world.wld", twld: "working/world.twld" }, hashes: { wld: "initial" } };
  writePair(join(world, "working"), "old");
  writePair(join(world, "original"), "old");
  writeFileSync(manifestPath, JSON.stringify(manifest));
  await createViewCache(world);
  const input = { manifestPath, tmlDir: dir, operations: [{ layer: "tile", id: 1, x: 120, y: 80, width: 1, height: 1 }] };
  return { input, world, manifest, get: path => readFileSync(join(world, path), "utf8") };
}

function writePair(directory, prefix) {
  mkdirSync(directory, { recursive: true });
  for (const ext of ["wld", "twld"]) writeFileSync(join(directory, "world." + ext), prefix + ext);
}
function run({ stage }) {
  const directory = join(stage, "out");
  writePair(directory, "new");
  return { directory, edit: {}, verification: {}, timings: {} };
}

test("publish the verified pair together, refresh view, retain generation hashes", async t => {
  const { input, world, get } = await fixture(t);
  const result = await saveWorldEdits(input, run);
  assert.equal(get("working/world.wld"), "newwld");
  assert.equal(get("working/world.twld"), "newtwld");
  assert.equal(get("original/world.wld"), "oldwld");
  assert.equal(get("original/world.twld"), "oldtwld");
  const m = JSON.parse(get("project.world.json"));
  assert.equal(m.hashes.wld, "initial");
  assert.deepEqual(m.workingHashes, result.hashes);
  assert.equal((await createViewCache(world)).sha256, result.hashes.wld);
});

test("failed reload, incomplete output and concurrent replacement cannot publish", async t => {
  const { input, world, get } = await fixture(t);
  const baseline = get("project.world.json");
  const view = get("view/meta.json");
  await assert.rejects(saveWorldEdits(input, () => { throw Error("reload failed"); }), /reload failed/);
  await assert.rejects(saveWorldEdits(input, args => {
    const output = run(args);
    rmSync(join(output.directory, "world.twld"));
    return output;
  }));
  assert.equal(get("working/world.wld"), "oldwld");
  assert.equal(get("working/world.twld"), "oldtwld");
  await assert.rejects(saveWorldEdits(input, args => {
    writePair(join(world, "working"), "later");
    return run(args);
  }), /changed/i);
  assert.equal(get("working/world.wld"), "laterwld");
  assert.equal(get("working/world.twld"), "latertwld");
  assert.equal(get("project.world.json"), baseline);
  assert.equal(get("view/meta.json"), view);
});

test("reject redirected paths and unexpected mod packages", async t => {
  const { input, manifest } = await fixture(t);
  await assert.rejects(saveWorldEdits({ ...input, artifact: "other.tmod" }, run), /target/i);
  manifest.working.wld = "original/world.wld";
  writeFileSync(input.manifestPath, JSON.stringify(manifest));
  assert.throws(() => readEditProject(input.manifestPath), /working/i);
});

test("a publication error restores both working files and the previous map", async t => {
  const { input, world, get } = await fixture(t);
  const original = get("project.world.json");
  const cache = get("view/meta.json");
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
  assert.equal(get("working/world.wld"), "oldwld");
  assert.equal(get("working/world.twld"), "oldtwld");
  assert.equal(get("project.world.json"), original);
  assert.equal(get("view/meta.json"), cache);
  await createViewCache(world);
});

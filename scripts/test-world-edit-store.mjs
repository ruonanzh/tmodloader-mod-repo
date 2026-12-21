import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { saveWorldEdits, readEditProject, readProtectedIndex } from "../tools/world/edit-store.mjs";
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

test("editor saves accept only the matching manifest revision and world pair", async t => {
  const { input, world, manifest, get } = await fixture(t);
  const { sha } = await import("../.pi/lib/mod-artifacts.ts");
  manifest.hashes = {
    wld: sha(join(world, "working/world.wld")),
    twld: sha(join(world, "working/world.twld")),
  };
  writeFileSync(input.manifestPath, JSON.stringify(manifest));
  const baseRevision = sha(input.manifestPath).slice(0, 32);
  const request = { ...input, baseRevision, changeId: "edit-1" };
  const unexpected = () => assert.fail("native save should not start");

  await assert.rejects(saveWorldEdits({ ...request, baseRevision: "0".repeat(32) }, unexpected), /revision/i);
  writePair(join(world, "working"), "player");
  await assert.rejects(saveWorldEdits(request, unexpected), /changed/i);
  assert.equal(get("working/world.wld"), "playerwld");

  writePair(join(world, "working"), "old");
  await assert.rejects(saveWorldEdits(request, () => { throw Error("reload failed"); }), /reload failed/);
  assert.equal(JSON.parse(get("project.world.json")).lastEditorChangeId, undefined);
  await saveWorldEdits(request, run);
  assert.equal(JSON.parse(get("project.world.json")).lastEditorChangeId, "edit-1");
  await saveWorldEdits({ manifestPath: input.manifestPath, changeId: "edit-1" }, unexpected);
  await assert.rejects(saveWorldEdits({ ...request, changeId: "edit-2" }, unexpected), /revision/i);
});

test("the editor command accepts a spaced project path and validates the staged request", async t => {
  const { input, world } = await fixture(t);
  const { default: register } = await import("../.pi/extensions/world-edit.ts");
  const { dirname } = await import("node:path");
  const { existsSync, renameSync } = await import("node:fs");
  const { sha } = await import("../.pi/lib/mod-artifacts.ts");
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
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  writeFileSync(manifestPath, JSON.stringify({ ...manifest, hashes: {
    wld: sha(join(relocated, "world", "working", "world.wld")),
    twld: sha(join(relocated, "world", "working", "world.twld")),
  } }));
  data.baseRevision = sha(manifestPath).slice(0, 32);
  writeFileSync(staged, JSON.stringify({ ...data, operations: [null] }));
  await assert.rejects(invoke(), /invalid world edit request/i);
  assert.ok(existsSync(staged));
  writeFileSync(staged, JSON.stringify(data));
  await assert.rejects(invoke(), /Missing tModLoader installation/i);
  assert.equal(existsSync(staged), false);
  assert.equal(JSON.parse(readFileSync(manifestPath, "utf8")).lastEditorChangeId, undefined);
  assert.equal(readFileSync(join(relocated, "world", "working", "world.wld"), "utf8"), "oldwld");
});

test("binary script save requires the loaded revision and exact working pair", async t => {
  const { input, world, manifest, get } = await fixture(t);
  const { sha } = await import("../.pi/lib/mod-artifacts.ts");
  manifest.hashes = {
    wld: sha(join(world, "working/world.wld")),
    twld: sha(join(world, "working/world.twld")),
  };
  writeFileSync(input.manifestPath, JSON.stringify(manifest));
  const baseRevision = sha(input.manifestPath);
  const { operations, ...script } = input;
  const patch = [{ x: 120, y: 80, blockId: 1, wallId: null, liquidType: 2, liquidAmount: 60 }];
  const unexpected = () => assert.fail("native save should not start");
  await assert.rejects(saveWorldEdits({ ...script, patch }, unexpected), /revision/i);
  writePair(join(world, "working"), "player");
  await assert.rejects(saveWorldEdits({ ...script, patch, baseRevision }, unexpected), /changed/i);

  writePair(join(world, "working"), "old");
  await saveWorldEdits({ ...script, patch, baseRevision }, async args => {
    assert.deepEqual(args.expectedWorkingHashes, manifest.hashes);
    assert.equal(args.operations, undefined);
    const path = join(args.stage, "sample.bin");
    await args.writePatch(path);
    assert.equal(readFileSync(path).toString("hex"), "5457503101000000780000005000000007010000003c01");
    return run(args);
  });
  assert.equal(get("working/world.wld"), "newwld");
});

test("protection lookup returns x-major masks from the matching saved pair", async t => {
  const { input, world, manifest } = await fixture(t);
  const { sha } = await import("../.pi/lib/mod-artifacts.ts");
  manifest.width = 2;
  manifest.height = 3;
  manifest.hashes = {
    wld: sha(join(world, "working/world.wld")),
    twld: sha(join(world, "working/world.twld")),
  };
  writeFileSync(input.manifestPath, JSON.stringify(manifest));
  const baseRevision = sha(input.manifestPath);
  const request = { ...input, baseRevision };
  async function scan({ stage, expectedWorkingHashes }) {
    assert.deepEqual(expectedWorkingHashes, manifest.hashes);
    const path = join(stage, "protection.bin");
    writeFileSync(path, Buffer.from("545749310200000003000000000102030407", "hex"));
    return { path, dimensions: { width: 2, height: 3 } };
  }
  assert.deepEqual([...await readProtectedIndex(request, scan)], [0, 1, 2, 3, 4, 7]);
  await assert.rejects(readProtectedIndex(request, async args => {
    const result = await scan(args);
    writePair(join(world, "working"), "later");
    return result;
  }), /changed/i);
});

test("the binary writer streams more than one million scripted changes", async t => {
  const { input, world, manifest } = await fixture(t);
  const { sha } = await import("../.pi/lib/mod-artifacts.ts");
  const { open } = await import("node:fs/promises");
  manifest.hashes = {
    wld: sha(join(world, "working/world.wld")),
    twld: sha(join(world, "working/world.twld")),
  };
  writeFileSync(input.manifestPath, JSON.stringify(manifest));
  const { operations, ...script } = input;
  const count = 1_001_000;
  const patch = {
    *[Symbol.iterator]() {
      for (let index = 0; index < count; index++) {
        yield { x: 1 + Math.floor(index / 1000), y: 1 + index % 1000, blockId: 1 };
      }
    }
  };
  await saveWorldEdits({ ...script, baseRevision: sha(input.manifestPath), patch }, async args => {
    const path = join(args.stage, "large.bin");
    await args.writePatch(path);
    const file = await open(path, "r");
    try {
      const header = Buffer.alloc(8);
      const { bytesRead } = await file.read(header, 0, 8, 0);
      assert.equal(bytesRead, 8);
      assert.equal(header.toString("ascii", 0, 4), "TWP1");
      assert.equal(header.readUInt32LE(4), count);
      assert.equal((await file.stat()).size, 8 + count * 11);
    } finally {
      await file.close();
    }
    return run(args);
  });
});

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  copyFile,
  link,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { runNativeEdit, runNativeProtection } from "../tools/world/edit-native.ts";
import { tmodBytes } from "./fixtures/tmod.mjs";

const probe = `
  const assert = require('node:assert/strict');
  const fs = require('node:fs');
  const path = require('node:path');
  const get = name => process.argv[process.argv.indexOf(name) + 1];
  const save = get('-tmlsavedirectory');
  const mods = path.join(save, 'Mods');
  if (process.argv.includes('-build')) {
    assert.equal(path.basename(get('-build')), 'LabEdit');
    fs.writeFileSync(path.join(mods, 'LabEdit.tmod'), Buffer.from('${tmodBytes("LabEdit").toString("base64")}', 'base64'));
    fs.writeFileSync(path.join(mods, 'enabled.json'), '["LabEdit"]');
  } else {
    const req = JSON.parse(fs.readFileSync(process.env.TERRA_WORLD_EDIT_REQUEST));
    assert.equal(req.world, get('-world'));
    assert.equal(req.save, save);
    assert.equal(req.tmlVersion, '1.0.0');
    assert.equal(get('-modpath'), mods);
    assert.equal(get('-ip'), '127.0.0.1');
    assert.equal(get('-port'), '0');
    assert.match(fs.readFileSync(get('-config'), 'utf8'), /^world=.*world\\.wld$/m);
    assert(!process.argv.includes('-autocreate'));
    assert(fs.existsSync(path.join(mods, 'LabEdit.tmod')));
    const enabled = JSON.parse(fs.readFileSync(path.join(mods, 'enabled.json')));
    assert.deepEqual(enabled, req.target ? ['LabEdit', req.target] : ['LabEdit']);
    if (req.target) assert(fs.existsSync(path.join(mods, req.target + '.tmod')));
    const report = {run: req.run, mode: req.mode, width: 4200, height: 1200, tilesChanged: 1,
      wallsChanged: 0, liquidsChanged: 0, digest: 'd'.repeat(64), pid: process.pid, world: req.world};
    const sidecar = req.world.slice(0, -4) + '.twld';
    if (req.mode === 'protection') {
      assert.equal(req.target, 'Target');
      assert.equal(req.operations, undefined);
      assert.equal(req.patchPath, undefined);
      assert.equal(path.dirname(req.protectedIndexPath), path.dirname(req.report));
      assert.equal(fs.readFileSync(req.world, 'utf8'), 'original wld');
      assert.equal(fs.readFileSync(sidecar, 'utf8'), 'original twld');
      fs.writeFileSync(req.protectedIndexPath, 'TWI1');
    } else if (req.mode === 'edit') {
      if (!req.operations) {
        assert.equal(path.dirname(req.patchPath), path.dirname(req.report));
        assert.equal(fs.readFileSync(req.patchPath).toString('hex'), '5457503100000000');
        assert.equal(req.protectedIndexPath, undefined);
        report.binary = true;
      }
      assert.equal(fs.readFileSync(req.world, 'utf8'), 'original wld');
      assert.equal(fs.readFileSync(sidecar, 'utf8'), 'original twld');
      fs.writeFileSync(req.world, 'edited wld');
      fs.writeFileSync(sidecar, 'edited twld');
    } else {
      assert.equal(req.mode, 'verify');
      const before = JSON.parse(fs.readFileSync(req.expectedReport));
      assert.equal(before.mode, 'edit');
      if (before.binary) {
        assert.equal(req.operations, undefined);
        assert.equal(req.patchPath, undefined);
        assert.equal(req.protectedIndexPath, undefined);
      }
      assert.equal(before.run, req.run);
      assert.notEqual(before.pid, process.pid);
      assert.notEqual(before.world, req.world);
      assert.equal(fs.readFileSync(req.world, 'utf8'), 'edited wld');
      assert.equal(fs.readFileSync(sidecar, 'utf8'), 'edited twld');
      if (req.operations?.[0].x === 71) report.digest = 'b'.repeat(64);
      if (req.operations?.[0].x === 72) fs.writeFileSync(sidecar, 'unexpected verify save');
      if (req.operations?.[0].x === 73) process.exit(3);
    }
    fs.writeFileSync(req.report, JSON.stringify(report));
  }
`;

async function setup(t) {
  const root = await mkdtemp(join(tmpdir(), "tml world edit runner "));
  t.after(() => rm(root, { recursive: true, force: true }));
  const tmlDir = join(root, "tml");
  const working = join(root, "working");
  const stage = join(root, "stage");
  for (const dir of [
    working,
    stage,
    join(tmlDir, "dotnet"),
    join(tmlDir, "Libraries"),
    join(tmlDir, "Content"),
  ]) {
    await mkdir(dir, { recursive: true });
  }
  const executable = join(
    tmlDir,
    "dotnet",
    process.platform === "win32" ? "dotnet.exe" : "dotnet",
  );
  if (process.platform === "win32") {
    await link(process.execPath, executable).catch(() =>
      copyFile(process.execPath, executable),
    );
  } else {
    const node = "'" + process.execPath.replaceAll("'", "'\\''") + "'";
    await writeFile(executable, `#!/bin/sh\nexec ${node} "$@"\n`, {
      mode: 0o700,
    });
  }
  for (const file of [
    "tModLoader.deps.json",
    "tModLoader.runtimeconfig.json",
    "tMLMod.targets",
  ]) {
    await writeFile(join(tmlDir, file), "");
  }
  await writeFile(join(tmlDir, "tModLoader.dll"), probe);
  await writeFile(join(working, "world.wld"), "original wld");
  await writeFile(join(working, "world.twld"), "original twld");
  const artifact = join(root, "Target.tmod");
  const bytes = tmodBytes("Target");
  await writeFile(artifact, bytes);
  const target = {
    name: "Target",
    version: "1.0.0",
    artifact,
    artifactHash: createHash("sha256").update(bytes).digest("hex"),
  };
  const operations = [
    { layer: "tile", id: 0, x: 70, y: 90, width: 1, height: 1 },
  ];
  return { tmlDir, working, stage, operations, target };
}

const pair = (directory) =>
  Promise.all(
    ["world.wld", "world.twld"].map((name) =>
      readFile(join(directory, name), "utf8"),
    ),
  );

test("edits both staged files, then reads the edited pair in a fresh isolated process", async (t) => {
  const options = await setup(t);
  const result = await runNativeEdit({ ...options, tmlVersion: "1.0.0" });
  assert.deepEqual(await pair(options.working), [
    "original wld",
    "original twld",
  ]);
  assert.deepEqual(await pair(result.directory), ["edited wld", "edited twld"]);
  assert.deepEqual((await readdir(result.directory)).sort(), [
    "world.twld",
    "world.wld",
  ]);
  assert.equal(result.edit.run, result.verification.run);
  assert.equal(result.edit.digest, result.verification.digest);
});

test("supports a world with no target and refuses a different world loader build", async (t) => {
  const options = await setup(t);
  const result = await runNativeEdit({ ...options, target: undefined });
  assert.deepEqual(await pair(result.directory), ["edited wld", "edited twld"]);
  const incompatible = await setup(t);
  await assert.rejects(
    runNativeEdit({ ...incompatible, tmlVersion: "1.1.0" }),
    /world loader build version/i,
  );
  assert.deepEqual(await pair(incompatible.working), [
    "original wld",
    "original twld",
  ]);
});

test("rejects a failed readback, report mismatch or save during verification", async (t) => {
  for (const [x, reason] of [
    [71, /verification digest/i],
    [72, /verification changed the world pair/i],
    [73, /exit 3/],
  ]) {
    const options = await setup(t);
    options.operations[0].x = x;
    await assert.rejects(runNativeEdit(options), reason);
    assert.deepEqual(await pair(options.working), [
      "original wld",
      "original twld",
    ]);
  }
});

test("rejects a missing sidecar, unsafe staging directory, and mismatched target identity", async (t) => {
  const options = await setup(t);
  await assert.rejects(
    runNativeEdit({ ...options, stage: options.working }),
    /empty staging directory/i,
  );
  await assert.rejects(
    runNativeEdit({
      ...options,
      target: { ...options.target, name: "labedit" },
    }),
    /reserved/i,
  );
  await assert.rejects(
    runNativeEdit({ ...options, target: { ...options.target, name: "Other" } }),
    /target package identity/i,
  );
  await rm(join(options.working, "world.twld"));
  await assert.rejects(runNativeEdit(options), /world\.twld/);
  assert.deepEqual(await readdir(options.stage), []);
});

test("reads back the binary edit independently", async t => {
  const { operations, ...options } = await setup(t);
  const expectedWorkingHashes = Object.fromEntries(["wld", "twld"].map(ext =>
    [ext, createHash("sha256").update("original " + ext).digest("hex")]));
  const result = await runNativeEdit({
    ...options,
    expectedWorkingHashes,
    writePatch: async patch => {
      await writeFile(patch, Buffer.from("5457503100000000", "hex"));
    },
  });
  assert.deepEqual(await pair(result.directory), ["edited wld", "edited twld"]);
  assert.deepEqual(await pair(options.working), ["original wld", "original twld"]);
});

test("exports protection from an isolated working pair", async t => {
  const { operations, ...options } = await setup(t);
  const result = await runNativeProtection(options);
  assert.equal(await readFile(result.path, "utf8"), "TWI1");
  assert.deepEqual(await pair(options.working), ["original wld", "original twld"]);
});

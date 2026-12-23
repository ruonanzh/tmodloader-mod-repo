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
import { validateWorldPair } from "../tools/world/edit-native.ts";
import { tmodBytes } from "./fixtures/tmod.mjs";

const probe = (behavior) => `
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
    assert.equal(path.dirname(req.world), path.join(save, 'Worlds'));
    assert.equal(req.save, save);
    assert.equal(req.tmlVersion, '1.0.0');
    assert.equal(get('-modpath'), mods);
    assert.equal(get('-ip'), '127.0.0.1');
    assert.equal(get('-port'), '0');
    assert(!process.argv.includes('-autocreate'));
    assert(fs.existsSync(path.join(mods, 'LabEdit.tmod')));
    const enabled = JSON.parse(fs.readFileSync(path.join(mods, 'enabled.json')));
    assert.deepEqual(enabled, req.target ? ['LabEdit', req.target] : ['LabEdit']);
    if (req.target) assert(fs.existsSync(path.join(mods, req.target + '.tmod')));
    const sidecar = req.world.slice(0, -4) + '.twld';
    assert.deepEqual(fs.readdirSync(path.dirname(req.world)).sort(), ['world.twld', 'world.wld']);
    assert.equal(fs.readFileSync(req.world, 'utf8'), 'candidate wld');
    assert.equal(fs.readFileSync(sidecar, 'utf8'), 'candidate twld');
    const behavior = '${behavior}';
    if (behavior === 'crash') process.exit(3);
    if (behavior === 'missing-report') process.exit(0);
    if (behavior === 'save') fs.writeFileSync(sidecar, 'unexpected save');
    if (behavior === 'fallback') fs.writeFileSync(req.world + '.bad', 'unexpected backup');
    fs.writeFileSync(req.report, JSON.stringify({
      run: behavior === 'foreign-report' ? 'unknown' : req.run,
      width: 4200, height: 1200,
      tmlVersion: behavior === 'wrong-loader' ? '1.1.0' : req.tmlVersion,
      targetVersion: behavior !== 'missing-target-version' && req.target ? '2.3.0' : undefined,
    }));
  }
`;

async function setup(t, behavior = "ready") {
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
  await writeFile(join(tmlDir, "tModLoader.dll"), probe(behavior));
  await writeFile(join(working, "world.wld"), "candidate wld");
  await writeFile(join(working, "world.twld"), "candidate twld");
  const artifact = join(root, "Target.tmod");
  const bytes = tmodBytes("Target");
  await writeFile(artifact, bytes);
  const target = {
    name: "Target",
    version: "1.0.0",
    artifact,
    artifactHash: createHash("sha256").update(bytes).digest("hex"),
  };
  return { tmlDir, working, stage, target };
}

const pair = (directory) =>
  Promise.all(
    ["world.wld", "world.twld"].map((name) =>
      readFile(join(directory, name), "utf8"),
    ),
  );
const candidate = ["candidate wld", "candidate twld"];

test("loads the candidate in a fresh isolated process and keeps both files intact", async (t) => {
  const options = await setup(t);
  const result = await validateWorldPair({ ...options, tmlVersion: "1.0.0" });
  assert.deepEqual(await pair(options.working), candidate);
  assert.deepEqual(
    await pair(join(options.stage, "verify", "save", "Worlds")),
    candidate,
  );
  assert.equal(result.verification.width, 4200);
  assert.equal(result.verification.height, 1200);
  assert.equal(result.verification.tmlVersion, "1.0.0");
  assert.equal(result.verification.targetVersion, "2.3.0");
  assert.ok(result.timings.verifyMs >= 0);
});

test("supports a world with no target and verifies against the active loader", async (t) => {
  const options = await setup(t);
  const { verification } = await validateWorldPair({ ...options, target: undefined, tmlVersion: "0.2.0" });
  assert.equal(verification.tmlVersion, "1.0.0");
  assert.equal(verification.targetVersion, undefined);
  assert.deepEqual(await pair(options.working), candidate);
});

test("rejects a failed load, missing or foreign report, save or fallback", async (t) => {
  for (const [behavior, reason] of [
    ["crash", /exit 3/],
    ["missing-report", /report\.json/],
    ["foreign-report", /native report run/i],
    ["wrong-loader", /native report loader version/i],
    ["missing-target-version", /native report target version/i],
    ["save", /verification changed the world pair/i],
    ["fallback", /unexpected files/i],
  ]) {
    const options = await setup(t, behavior);
    await assert.rejects(validateWorldPair(options), reason);
    assert.deepEqual(await pair(options.working), candidate);
  }
});

test("rejects a missing sidecar, unsafe staging directory, and mismatched target identity", async (t) => {
  const options = await setup(t);
  await assert.rejects(
    validateWorldPair({ ...options, stage: options.working }),
    /empty staging directory/i,
  );
  await assert.rejects(
    validateWorldPair({
      ...options,
      target: { ...options.target, name: "labedit" },
    }),
    /reserved/i,
  );
  await assert.rejects(
    validateWorldPair({
      ...options,
      target: { ...options.target, name: "Other" },
    }),
    /target package identity/i,
  );
  await assert.rejects(
    validateWorldPair({
      ...options,
      target: { ...options.target, artifactHash: "0".repeat(64) },
    }),
    /target artifact hash/i,
  );
  await rm(join(options.working, "world.twld"));
  await assert.rejects(validateWorldPair(options), /world\.twld/);
  assert.deepEqual(await readdir(options.stage), []);
});

test("the active loader decides whether a target built for another version loads", async t => {
  const options = await setup(t);
  const bytes = await readFile(options.target.artifact);
  bytes.write("0.9.0", 5);
  await writeFile(options.target.artifact, bytes);
  options.target.version = "0.9.0";
  options.target.artifactHash = createHash("sha256").update(bytes).digest("hex");
  const { verification } = await validateWorldPair(options);
  assert.equal(verification.tmlVersion, "1.0.0");
  assert.equal(verification.targetVersion, "2.3.0");
});

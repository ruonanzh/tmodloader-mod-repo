import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { constants, createReadStream } from "node:fs";
import {
  copyFile,
  lstat,
  mkdir,
  readFile,
  readdir,
  realpath,
  writeFile,
} from "node:fs/promises";
import { isAbsolute, join, relative, sep } from "node:path";
import { buildTml, prepare, readTmod } from "../../.pi/lib/tml-build.ts";

export type NativeEditOperation = {
  layer: "tile" | "wall" | "liquid";
  id: number | null;
  x: number;
  y: number;
  width: number;
  height: number;
  amount?: number;
};

type Target = {
  artifact: string;
  artifactHash: string;
  name: string;
  version: string;
};

type Report = {
  run: string;
  width: number;
  height: number;
  tmlVersion: string;
  targetVersion?: string;
};

const pairNames = ["world.wld", "world.twld"];

async function digest(file: string, signal?: AbortSignal) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file, { signal }))
    hash.update(chunk);
  return hash.digest("hex");
}

async function checkFile(file: string) {
  const stat = await lstat(file);
  assert.ok(
    stat.isFile() && stat.size > 0,
    "Expected a nonempty regular file: " + file,
  );
}

async function copyPair(source: string, destination: string) {
  await mkdir(destination);
  for (const name of pairNames) {
    const file = join(source, name);
    await checkFile(file);
    await copyFile(file, join(destination, name), constants.COPYFILE_EXCL);
  }
}

async function hashPair(directory: string, signal?: AbortSignal) {
  return Promise.all(
    pairNames.map(async (name) => {
      const file = join(directory, name);
      await checkFile(file);
      return digest(file, signal);
    }),
  );
}

async function readReport(
  file: string,
  run: string,
  tmlVersion: string,
  target?: Target,
): Promise<Report> {
  await checkFile(file);
  const report = JSON.parse(await readFile(file, "utf8")) as Report;
  assert.equal(report.run, run, "Native report run");
  assert.equal(report.tmlVersion, tmlVersion, "Native report loader version");
  if (target) {
    assert.ok(
      typeof report.targetVersion === "string" && report.targetVersion.trim(),
      "Native report target version missing",
    );
  } else {
    assert.equal(report.targetVersion, undefined, "Unexpected native report target version");
  }
  for (const value of [report.width, report.height]) {
    assert.ok(
      Number.isSafeInteger(value) && value > 0,
      "Native report dimensions",
    );
  }
  return report;
}

export async function validateWorldPair({
  tmlDir,
  stage,
  working,
  target,
  signal,
}: {
  tmlDir: string;
  stage: string;
  working: string;
  target?: Target;
  signal?: AbortSignal;
}) {
  const started = performance.now();
  signal?.throwIfAborted();
  assert.ok(
    [tmlDir, stage, working].every(isAbsolute),
    "Expected absolute native validation paths",
  );
  assert.ok(
    (await lstat(stage)).isDirectory() && !(await readdir(stage)).length,
    "Expected an empty staging directory",
  );
  assert.ok(
    (await lstat(working)).isDirectory(),
    "Expected a working world directory",
  );
  stage = await realpath(stage);
  working = await realpath(working);
  tmlDir = await realpath(tmlDir);
  assert.doesNotMatch(stage, /[\r\n]/u, "Invalid native staging path");
  const location = relative(working, stage);
  assert.ok(
    location === ".." ||
      location.startsWith(".." + sep) ||
      isAbsolute(location),
    "Staging directory must be outside the working world directory",
  );
  const candidate = await hashPair(working, signal);
  if (target) {
    assert.match(
      target.name,
      /^[A-Za-z_][A-Za-z0-9_]*$/,
      "Target package name",
    );
    assert.doesNotMatch(
      target.name,
      /^(labedit|modloader)$/i,
      "Reserved probe name",
    );
    assert.ok(
      isAbsolute(target.artifact),
      "Expected absolute target artifact path",
    );
    await checkFile(target.artifact);
    assert.equal(
      await digest(target.artifact, signal),
      target.artifactHash,
      "Target artifact hash",
    );
    assert.deepEqual(
      readTmod(target.artifact),
      { name: target.name, version: target.version },
      "Target package identity",
    );
  }

  const buildStarted = performance.now();
  const built = await buildTml({
    tmlDir,
    sourceDir: join(import.meta.dirname, "LabEdit"),
    root: join(stage, "build"),
    signal,
  });
  if (target)
    assert.equal(built.version, target.version, "Target loader build version");
  const buildMs = Math.round(performance.now() - buildStarted);
  const verifyStarted = performance.now();
  const ctx = prepare(tmlDir, join(stage, "verify"), signal);
  const directory = join(ctx.save, "Worlds");
  const world = join(directory, "world.wld");
  await copyPair(working, directory);
  assert.deepEqual(
    await hashPair(directory, signal),
    candidate,
    "Staged world pair changed",
  );

  const enabled = ["LabEdit"];
  await copyFile(
    built.artifact,
    join(ctx.mods, "LabEdit.tmod"),
    constants.COPYFILE_EXCL,
  );
  if (target) {
    const staged = join(ctx.mods, target.name + ".tmod");
    await copyFile(target.artifact, staged, constants.COPYFILE_EXCL);
    assert.equal(
      await digest(staged, signal),
      target.artifactHash,
      "Staged target artifact hash",
    );
    enabled.push(target.name);
  }
  await writeFile(join(ctx.mods, "enabled.json"), JSON.stringify(enabled));
  const run = randomUUID();
  const report = join(ctx.root, "report.json");
  const request = join(ctx.root, "request.json");
  ctx.env.TERRA_WORLD_EDIT_REQUEST = request;
  await writeFile(
    request,
    JSON.stringify({
      run,
      save: ctx.save,
      world,
      report,
      tmlVersion: built.version,
      target: target?.name,
    }),
  );
  await ctx.run([
    "-modpath",
    ctx.mods,
    "-world",
    world,
    "-ip",
    "127.0.0.1",
    "-port",
    "0",
    "-password",
    randomUUID(),
    "-noupnp",
    "-autoshutdown",
  ]);
  const verification = await readReport(report, run, built.version, target);
  assert.deepEqual(
    (await readdir(directory)).sort(),
    [...pairNames].sort(),
    "Unexpected files in native verification world directory",
  );
  assert.deepEqual(
    await hashPair(directory, signal),
    candidate,
    "Native verification changed the world pair",
  );
  assert.deepEqual(
    await hashPair(working, signal),
    candidate,
    "Candidate world pair changed during native verification",
  );
  return {
    verification,
    timings: {
      buildMs,
      verifyMs: Math.round(performance.now() - verifyStarted),
      totalMs: Math.round(performance.now() - started),
    },
  };
}

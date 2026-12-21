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
  modVersion?: string;
};

type Mode = "edit" | "verify" | "protection";
type WorkingHashes = { wld: string; twld: string };
type WritePatch = (patchPath: string) => void | Promise<void>;
type Report = {
  run: string;
  mode: Mode;
  width: number;
  height: number;
  tilesChanged: number;
  wallsChanged: number;
  liquidsChanged: number;
  digest: string;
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
  mode: Mode,
): Promise<Report> {
  await checkFile(file);
  const report = JSON.parse(await readFile(file, "utf8")) as Report;
  assert.equal(report.run, run, "Native report run");
  assert.equal(report.mode, mode, "Native report mode");
  for (const value of [report.width, report.height]) {
    assert.ok(
      Number.isSafeInteger(value) && value > 0,
      "Native report dimensions",
    );
  }
  for (const count of [
    report.tilesChanged,
    report.wallsChanged,
    report.liquidsChanged,
  ]) {
    assert.ok(
      Number.isSafeInteger(count) && count >= 0,
      "Native report change count",
    );
  }
  assert.match(report.digest, /^[0-9a-f]{64}$/, "Native report digest");
  return report;
}

async function runNative({
  tmlDir,
  tmlVersion,
  stage,
  working,
  operations,
  writePatch,
  expectedWorkingHashes,
  protectionOnly,
  target,
  signal,
}: {
  tmlDir: string;
  tmlVersion?: string;
  stage: string;
  working: string;
  operations?: readonly NativeEditOperation[];
  writePatch?: WritePatch;
  expectedWorkingHashes?: WorkingHashes;
  protectionOnly?: boolean;
  target?: Target;
  signal?: AbortSignal;
}) {
  assert.equal(Number(operations !== undefined) + Number(writePatch !== undefined) + Number(Boolean(protectionOnly)),
    1, "Expected one native edit format");
  const started = performance.now();
  signal?.throwIfAborted();
  assert.ok(
    [tmlDir, stage, working].every(isAbsolute),
    "Expected absolute native edit paths",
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
  for (const name of pairNames) await checkFile(join(working, name));
  const baseline = expectedWorkingHashes && [expectedWorkingHashes.wld, expectedWorkingHashes.twld];
  if (baseline) assert.deepEqual(await hashPair(working, signal), baseline, "Working world pair changed");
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
  if (tmlVersion !== undefined)
    assert.equal(built.version, tmlVersion, "World loader build version");
  if (target)
    assert.equal(built.version, target.version, "Target loader build version");
  const buildMs = Math.round(performance.now() - buildStarted);
  const run = randomUUID();
  const protectedIndexPath = join(stage, "protection", "protection.bin");

  async function invoke(mode: Mode, source: string, expectedReport?: string) {
    const ctx = prepare(tmlDir, join(stage, mode), signal);
    const patchPath = mode === "edit" && writePatch ? join(ctx.root, "patch.bin") : undefined;
    if (writePatch && patchPath) {
      await writePatch(patchPath);
      signal?.throwIfAborted();
      await checkFile(patchPath);
    }
    const directory = join(ctx.save, "Worlds");
    const world = join(directory, "world.wld");
    await copyPair(source, directory);
    if (baseline && mode !== "verify")
      assert.deepEqual(await hashPair(directory, signal), baseline, "Staged world pair changed");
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
    const config = join(ctx.root, "serverconfig.txt");
    await writeFile(
      config,
      [
        "world=" + world,
        "upnp=0",
        "port=0",
        "password=" + randomUUID(),
        "",
      ].join("\n"),
    );
    const report = join(ctx.root, "report.json");
    const request = join(ctx.root, "request.json");
    ctx.env.TERRA_WORLD_EDIT_REQUEST = request;
    await writeFile(
      request,
      JSON.stringify({
        run,
        mode,
        save: ctx.save,
        world,
        report,
        tmlVersion: built.version,
        target: target?.name,
        targetVersion: target?.modVersion,
        operations,
        patchPath,
        protectedIndexPath: mode === "protection" ? protectedIndexPath : undefined,
        expectedReport,
      }),
    );
    await ctx.run([
      "-modpath",
      ctx.mods,
      "-config",
      config,
      "-world",
      world,
      "-ip",
      "127.0.0.1",
      "-port",
      "0",
      "-noupnp",
      "-autoshutdown",
    ]);
    return { directory, report, observed: await readReport(report, run, mode) };
  }

  async function scanProtection() {
    const scan = await invoke("protection", working);
    await checkFile(protectedIndexPath);
    if (baseline) assert.deepEqual(await hashPair(scan.directory, signal), baseline, "Protection scan changed the world pair");
    return { protectedIndexPath, dimensions: scan.observed };
  }
  if (protectionOnly) return scanProtection();

  const editStarted = performance.now();
  const edited = await invoke("edit", working);
  const editedHashes = await hashPair(edited.directory, signal);
  const editMs = Math.round(performance.now() - editStarted);
  const verifyStarted = performance.now();
  const verified = await invoke("verify", edited.directory, edited.report);
  assert.equal(
    verified.observed.width,
    edited.observed.width,
    "Native verification width",
  );
  assert.equal(
    verified.observed.height,
    edited.observed.height,
    "Native verification height",
  );
  assert.equal(
    verified.observed.digest,
    edited.observed.digest,
    "Native verification digest",
  );
  for (const layer of [
    "tilesChanged",
    "wallsChanged",
    "liquidsChanged",
  ] as const) {
    assert.equal(
      verified.observed[layer],
      edited.observed[layer],
      "Native verification change count",
    );
  }
  assert.deepEqual(
    await hashPair(verified.directory, signal),
    editedHashes,
    "Native verification changed the world pair",
  );
  const verifyMs = Math.round(performance.now() - verifyStarted);
  const directory = join(stage, "result");
  await copyPair(edited.directory, directory);
  assert.deepEqual(
    await hashPair(directory, signal),
    editedHashes,
    "Native edit result changed after verification",
  );
  return {
    directory,
    edit: edited.observed,
    verification: verified.observed,
    timings: {
      buildMs,
      editMs,
      verifyMs,
      totalMs: Math.round(performance.now() - started),
    },
  };
}

type NativeInput = Parameters<typeof runNative>[0];

export async function runNativeEdit(input: Omit<NativeInput, "protectionOnly">) {
  const result = await runNative(input);
  assert.ok("directory" in result, "Missing native edit result");
  return result;
}

export async function runNativeProtection(
  input: Omit<NativeInput, "operations" | "writePatch" | "protectionOnly">,
) {
  const result = await runNative({ ...input, protectionOnly: true });
  assert.ok("protectedIndexPath" in result, "Missing native protection result");
  return { path: result.protectedIndexPath, dimensions: result.dimensions };
}

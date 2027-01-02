import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { constants } from "node:fs";
import {
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rm,
  writeFile,
} from "node:fs/promises";
import { basename, isAbsolute, join, relative, sep } from "node:path";
import { buildTml, prepare, readTmod } from "../../.pi/lib/tml-build.ts";
import { checkSnapshot, type Snapshot } from "../headless-test/world-snapshot.ts";

const sizes = {
  small: { id: 1, width: 4200, height: 1200 },
  medium: { id: 2, width: 6400, height: 1800 },
  large: { id: 3, width: 8400, height: 2400 },
};
const modes = { classic: 0, expert: 1, master: 2, journey: 3 };
const evils = { random: -1, corruption: 0, crimson: 1 };
type Options = {
  size: keyof typeof sizes;
  difficulty: keyof typeof modes;
  evil: keyof typeof evils;
  seed: string;
  name: string;
};
type Target = {
  artifact: string;
  artifactHash: string;
  name: string;
  version: string;
};
type Captured = Snapshot & {
  name: string;
  seedText: string;
  tmlVersion: string;
  gameVersion: string;
  targetVersion?: string;
};
const sha = async (file: string) =>
  createHash("sha256").update(await readFile(file)).digest("hex");

function checkOptions(opts: Options) {
  assert.ok(Object.hasOwn(sizes, opts.size), "Invalid world size");
  assert.ok(Object.hasOwn(modes, opts.difficulty), "Invalid world difficulty");
  assert.ok(Object.hasOwn(evils, opts.evil), "Invalid world evil");
  for (const [key, max] of [["name", 27], ["seed", 39]] as const) {
    const text = opts[key];
    assert.ok(
      typeof text === "string" && text.length > 0 && text.length <= max &&
      text === text.trim() && !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(text),
      "Invalid world " + key,
    );
  }
}

async function createScratch(root: string) {
  const preview = join(root, ".preview");
  await mkdir(preview, { recursive: true });
  assert.ok((await lstat(preview)).isDirectory(), "Invalid preview directory");
  return mkdtemp(join(preview, ".native-world-"));
}

async function checkTarget(target: Target) {
  assert.match(target.name, /^[A-Za-z_][A-Za-z0-9_]*$/, "Target package name");
  assert.ok(!/^(labworld|modloader)$/i.test(target.name), "Reserved probe name");
  assert.equal(await sha(target.artifact), target.artifactHash, "Target artifact hash");
  assert.deepEqual(readTmod(target.artifact), { name: target.name, version: target.version }, "Target package identity or loader version");
}

async function checkEmpty(dir: string, root: string) {
  assert.ok(
    (await lstat(dir)).isDirectory() && !(await readdir(dir)).length,
    "Empty candidate directory required",
  );
  const child = relative(root, await realpath(dir));
  assert.ok(child && child !== ".." && !child.startsWith(".." + sep) && !isAbsolute(child),
    "Candidate directory outside project");
}

async function checkNoPlayerFiles(dir: string) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) await checkNoPlayerFiles(join(dir, entry.name));
    else assert.doesNotMatch(entry.name, /\.(t?plr|map)(\.|$)/i, "Unexpected player output");
  }
}

export async function createGenerator(tmlDir: string, root: string, target?: Target) {
  root = await realpath(root);
  if (target) {
    target = { ...target, artifact: await realpath(target.artifact) };
    await checkTarget(target);
  }

  let probe: Promise<{ bytes: Buffer; version: string }> | undefined;
  async function compile() {
    const scratch = await createScratch(root);
    try {
      const sourceDir = join(scratch, "src", "LabWorld");
      await mkdir(sourceDir, { recursive: true });
      for (const name of ["build.txt", "Generation.cs", "Survey.cs"])
        await copyFile(join(import.meta.dirname, "LabWorld", name), join(sourceDir, name));
      await copyFile(join(import.meta.dirname, "LabEdit", "TerrainRegistry.cs"), join(sourceDir, "TerrainRegistry.cs"));
      await copyFile(
        join(import.meta.dirname, "..", "headless-test", "LabTick", "WorldSnapshot.cs"),
        join(sourceDir, "WorldSnapshot.cs"),
      );
      const { artifact, version } = await buildTml({
        tmlDir,
        sourceDir,
        root: join(scratch, "build"),
      });
      return { bytes: await readFile(artifact), version };
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
  }

  return async function generate(opts: Options, dir: string): Promise<void> {
    checkOptions(opts);
    await checkEmpty(dir, root);
    if (target) await checkTarget(target);
    const built = await (probe ??= compile().catch((error: unknown) => {
      probe = undefined;
      throw error;
    }));
    if (target) assert.equal(built.version, target.version, "Target loader build version");
    const scratch = await createScratch(root);
    try {
      const ctx = prepare(tmlDir, join(scratch, "run"));
      const capture = join(ctx.root, "capture");
      const worlds = join(ctx.save, "Worlds");
      const world = join(worlds, "world.wld");
      const run = randomUUID();
      const size = sizes[opts.size];
      await mkdir(capture);
      await mkdir(worlds);
      const enabled = ["LabWorld"];
      const probePath = join(ctx.mods, "LabWorld.tmod");
      await writeFile(probePath, built.bytes, { flag: "wx" });
      assert.deepEqual(readTmod(probePath), { name: "LabWorld", version: built.version });
      if (target) {
        const staged = join(ctx.mods, target.name + ".tmod");
        await copyFile(target.artifact, staged, constants.COPYFILE_EXCL);
        assert.equal(await sha(staged), target.artifactHash, "Staged target artifact hash");
        enabled.push(target.name);
      }
      await writeFile(join(ctx.mods, "enabled.json"), JSON.stringify(enabled));
      const config = join(ctx.root, "serverconfig.txt");
      assert.doesNotMatch(world, /[\r\n]/u, "Invalid native world path");
      await writeFile(config, [
        "world=" + world,
        "worldname=" + opts.name,
        "seed=" + opts.seed,
        "difficulty=" + modes[opts.difficulty],
        "autocreate=" + size.id,
        "upnp=0",
        "port=0",
        "password=" + randomUUID(),
        "",
      ].join("\n"));
      const request = join(ctx.root, "request.json");
      ctx.env.TERRA_WORLD_REQUEST = request;
      await writeFile(request, JSON.stringify({
        Run: run, Save: ctx.save, World: world, Capture: capture,
        TmlVersion: built.version, Target: target?.name, Name: opts.name,
        SeedText: opts.seed, Width: size.width, Height: size.height,
        Mode: modes[opts.difficulty], Evil: evils[opts.evil],
      }));
      await ctx.run([
        "-modpath", ctx.mods, "-config", config, "-world", world,
        "-ip", "127.0.0.1", "-port", "0", "-noupnp", "-autoshutdown",
      ], undefined, 600_000);
      if (target) await checkTarget(target);
      await checkNoPlayerFiles(ctx.save);
      await checkNoPlayerFiles(join(ctx.root, "vanilla"));
      const snapshotPath = join(capture, "snapshot.json");
      const observed = JSON.parse(await readFile(snapshotPath, "utf8")) as Captured;
      checkSnapshot(observed, run);
      assert.equal(observed.name, opts.name);
      assert.equal(observed.seedText, opts.seed);
      assert.equal(observed.width, size.width);
      assert.equal(observed.height, size.height);
      assert.equal(observed.mode, modes[opts.difficulty]);
      assert.equal(observed.tmlVersion, built.version);
      assert.match(observed.gameVersion, /^\d+(\.\d+){2,3}$/);
      assert.equal(typeof observed.flags.crimson, "boolean");
      if (opts.evil !== "random") assert.equal(observed.flags.crimson, opts.evil === "crimson");
      const { targetVersion, ...snapshot } = observed;
      if (target) assert.ok(targetVersion, "Missing generated mod version");
      const publicTarget = target && {
        name: target.name, version: targetVersion, artifactHash: target.artifactHash,
      };
      await writeFile(snapshotPath, JSON.stringify({ ...snapshot, size: opts.size, target: publicTarget }));
      const files = [
        world, join(worlds, "world.twld"), snapshotPath,
        join(capture, "survey.json"), join(capture, "map.rgba"),
      ];
      if ((await readdir(capture)).includes("spawn.rgba")) files.push(join(capture, "spawn.rgba"));
      for (const file of files) {
        const stat = await lstat(file);
        assert.ok(stat.isFile() && stat.size > 0, "Missing native output: " + file);
      }
      await checkEmpty(dir, root);
      const copied: string[] = [];
      try {
        for (const file of files) {
          const dest = join(dir, basename(file));
          await copyFile(file, dest, constants.COPYFILE_EXCL);
          copied.push(dest);
        }
      } catch (error) {
        await Promise.all(copied.map((file) => rm(file, { force: true })));
        throw error;
      }
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
  };
}

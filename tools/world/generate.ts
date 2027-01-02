import { randomInt, randomUUID } from "node:crypto";
import {
  constants,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import { parseArgs } from "node:util";
import { candidatePattern } from "./paths.ts";
import { worldEditorLink } from "./delivery.ts";
import { readPaths } from "../../.pi/lib/game-paths.ts";
import { project, requirePlain, sha, verified } from "../../.pi/lib/mod-artifacts.ts";
import type { createGenerator } from "./native.ts";
import type { renderPreview } from "./preview.ts";

const sizes = ["small", "medium", "large"] as const;
const difficulties = ["classic", "expert", "master", "journey"] as const;
const evils = ["random", "corruption", "crimson"] as const;
const maxSeed = 2 ** 31 - 1;
const maxCount = 10;
const shaPattern = /^[a-f0-9]{64}$/;
const worldFiles = { wld: "world.wld", twld: "world.twld" };
const requiredFiles = [...Object.values(worldFiles), "snapshot.json", "survey.json", "map.png"];
const usage = `Usage:
  node tools/world/generate.ts your_mods/<project> [--size small|medium|large] [--difficulty classic|expert|master|journey] [--evil random|corruption|crimson] [--name <name>] [--seed <seed> | --count <number>] [--mod]
  node tools/world/generate.ts your_mods/<project> --select <candidate-id>`;

type Services = {
  createGenerator?: typeof createGenerator;
  renderPreview?: typeof renderPreview;
  print?: (line: string) => void;
};

type SnapshotMetadata = {
  name: string;
  seedText: string;
  size: (typeof sizes)[number];
  width: number;
  height: number;
  mode: number;
  flags: { crimson: boolean };
  gameVersion: string;
  tmlVersion: string;
  target?: { name: string; version: string; artifactHash: string };
  terrain?: unknown;
  worldHashes?: { wld: string; twld: string };
};

function option<T extends string>(value: string | undefined, choices: readonly T[], name: string) {
  const selected = choices.find((choice) => choice === (value ?? choices[0]));
  if (!selected) throw Error(`ARGUMENT: --${name} expects ${choices.join(", ")}.`);
  return selected;
}

function checkedText(value: string, maxLength: number, name: string) {
  const text = value.trim();
  if (!text || text.length > maxLength || /[\p{Cc}\p{Zl}\p{Zp}]/u.test(value)) {
    throw Error(`ARGUMENT: --${name} expects 1 to ${maxLength} UTF-16 units without control characters.`);
  }
  return text;
}

function args(argv: string[]) {
  const { positionals, values, tokens } = parseArgs({
    args: argv,
    allowPositionals: true,
    tokens: true,
    options: {
      size: { type: "string" },
      difficulty: { type: "string" },
      evil: { type: "string" },
      seed: { type: "string" },
      name: { type: "string" },
      count: { type: "string" },
      mod: { type: "boolean" },
      select: { type: "string" },
    },
  });
  if (positionals.length !== 1) throw Error("ARGUMENT: Supply one project under your_mods/.\n" + usage);
  const names = tokens.flatMap((token) => token.kind === "option" ? [token.name] : []);
  if (names.length !== new Set(names).size) throw Error("ARGUMENT: Supply each option only once.");
  const [modDir] = positionals;
  if (values.select !== undefined) {
    if (!candidatePattern.test(values.select) || names.length !== 1) {
      throw Error("ARGUMENT: Supply one candidate ID with --select and omit generation options.");
    }
    return { modDir, select: values.select } as const;
  }
  const count = values.count === undefined ? 1 : Number(values.count);
  const seed = values.seed === undefined ? undefined : checkedText(values.seed, 39, "seed");
  if (!/^[1-9][0-9]*$/.test(values.count ?? "1") || count > maxCount) {
    throw Error(`ARGUMENT: --count expects an integer from 1 to ${maxCount}.`);
  }
  if (seed !== undefined && count > 1) {
    throw Error("ARGUMENT: Use one explicit seed per command or omit --seed for multiple distinct random seeds.");
  }
  return {
    modDir,
    mod: values.mod,
    count,
    seed,
    settings: {
      size: option(values.size, sizes, "size"),
      difficulty: option(values.difficulty, difficulties, "difficulty"),
      evil: option(values.evil, evils, "evil"),
      name: checkedText(values.name ?? "World", 27, "name"),
    },
  } as const;
}

function directory(path: string, create: boolean) {
  const existing = requirePlain(path);
  if (existing?.isDirectory()) return path;
  if (existing || !create) throw Error("DIRECTORY: Expected a directory at " + path);
  try {
    mkdirSync(path);
  } catch (cause) {
    if ((cause as NodeJS.ErrnoException).code !== "EEXIST") throw cause;
    if (!requirePlain(path)?.isDirectory()) throw Error("DIRECTORY: Expected a directory at " + path);
  }
  return path;
}

function candidatesDirectory(root: string, create: boolean) {
  const preview = directory(join(root, ".preview"), create);
  return directory(join(preview, "candidates"), create);
}

function receipt(dir: string) {
  for (const name of requiredFiles) {
    const file = requirePlain(join(dir, name));
    if (!file?.isFile() || file.size === 0) throw Error("CANDIDATE_INCOMPLETE: Missing or empty " + name);
  }
  const spawn = requirePlain(join(dir, "spawn.png"));
  if (spawn && (!spawn.isFile() || spawn.size === 0)) throw Error("CANDIDATE_INCOMPLETE: Invalid spawn.png");
  const snapshot: SnapshotMetadata = JSON.parse(readFileSync(join(dir, "snapshot.json"), "utf8"));
  if (
    !snapshot ||
    !sizes.includes(snapshot.size) ||
    !Number.isSafeInteger(snapshot.width) || snapshot.width < 1 ||
    !Number.isSafeInteger(snapshot.height) || snapshot.height < 1 ||
    !Number.isInteger(snapshot.mode) || !difficulties[snapshot.mode] ||
    typeof snapshot.flags?.crimson !== "boolean" ||
    [snapshot.name, snapshot.seedText, snapshot.gameVersion, snapshot.tmlVersion].some(
      (value) => typeof value !== "string" || !value.trim(),
    ) ||
    (snapshot.target !== undefined && (
      !snapshot.target || typeof snapshot.target.name !== "string" || !snapshot.target.name ||
      typeof snapshot.target.version !== "string" || !snapshot.target.version ||
      typeof snapshot.target.artifactHash !== "string" || !shaPattern.test(snapshot.target.artifactHash)
    ))
  ) throw Error("CANDIDATE_INVALID: Missing or invalid world metadata in snapshot.json.");
  return { snapshot, spawn };
}

async function select(root: string, id: string) {
  const candidate = directory(join(candidatesDirectory(root, false), id), false);
  const { snapshot } = receipt(candidate);
  const expected = snapshot.worldHashes;
  if (typeof expected?.wld !== "string" || !shaPattern.test(expected.wld) ||
    typeof expected.twld !== "string" || !shaPattern.test(expected.twld)) {
    throw Error("CANDIDATE_INVALID: The candidate has no valid save checksums. Generate the candidate again.");
  }
  const world = join(directory(join(root, "worlds"), true), id);
  // Reserve the destination before copying, including when two invocations race.
  try {
    mkdirSync(world);
  } catch (cause) {
    if ((cause as NodeJS.ErrnoException).code === "EEXIST") {
      throw Error("WORLD_EXISTS: This candidate already has a world. Open its existing manifest. " +
        worldEditorLink(dirname(dirname(root)), join(world, "project.world.json")));
    }
    throw cause;
  }
  const manifest = join(world, "project.world.json");
  try {
    mkdirSync(join(world, "original"));
    mkdirSync(join(world, "working"));
    const original = { wld: "original/world.wld", twld: "original/world.twld" };
    const working = { wld: "working/world.wld", twld: "working/world.twld" };
    for (const kind of ["wld", "twld"] as const) {
      const baseline = join(world, original[kind]);
      copyFileSync(join(candidate, worldFiles[kind]), baseline, constants.COPYFILE_EXCL);
      if (sha(baseline) !== expected[kind]) {
        throw Error("CANDIDATE_CHANGED: Checksum mismatch for " + worldFiles[kind] + ". Generate the candidate again.");
      }
      copyFileSync(baseline, join(world, working[kind]), constants.COPYFILE_EXCL);
    }
    const { name, seedText, size, width, height, mode, flags, gameVersion, tmlVersion, target } = snapshot;
    const metadata = {
      version: 1, candidateId: id, name, seed: seedText, size, width, height,
      difficulty: difficulties[mode], evil: flags.crimson ? "crimson" : "corruption",
      gameVersion, tmlVersion,
      target: target && { name: target.name, version: target.version, artifactHash: target.artifactHash },
      terrain: target && snapshot.terrain,
      original, working,
      hashes: { wld: expected.wld, twld: expected.twld },
    };
    const { createViewCache, maxWorldBytes } = await import("./view-cache.mjs");
    // A valid world can exceed the viewer limit. Keep the playable pair in that case.
    if (statSync(join(world, working.wld)).size <= maxWorldBytes) await createViewCache(world);
    writeFileSync(manifest, JSON.stringify(metadata, null, 2) + "\n", { flag: "wx" });
    return manifest;
  } catch (cause) {
    rmSync(world, { recursive: true, force: true });
    throw cause;
  }
}

export async function runWorldCommand(argv: string[], cwd = process.cwd(), services: Services = {}) {
  const print = services.print ?? console.log;
  if (argv.length === 1 && argv[0] === "--help") return print(usage);
  const command = args(argv);
  const root = project(cwd, command.modDir);
  if (command.select !== undefined) {
    const manifest = await select(root, command.select);
    print("PASS: Selected world " + JSON.stringify({ candidateId: command.select, project: manifest }));
    return print(worldEditorLink(dirname(dirname(root)), manifest));
  }
  const { tmlDir } = readPaths(dirname(dirname(root)));
  if (!tmlDir || !isAbsolute(tmlDir) || !statSync(join(tmlDir, "tModLoader.dll"), { throwIfNoEntry: false })?.isFile()) {
    throw Error("TML_REQUIRED: Run try_set_game_dir and check_runtime with target=tml to verify the tModLoader installation.");
  }
  const target = command.mod ? await verified(root).catch((cause: unknown) => {
    throw Error("VALIDATION_REQUIRED: Run validate_mod on this project before using --mod. " + String(cause), { cause });
  }) : undefined;
  const dependency = target && { name: target.name, version: target.version, artifact: target.artifact, artifactHash: target.artifactHash };
  const create = services.createGenerator ?? (await import("./native.ts")).createGenerator;
  const render = services.renderPreview ?? (await import("./preview.ts")).renderPreview;
  const parent = candidatesDirectory(root, true);
  const generate = await create(tmlDir, root, dependency);
  const seeds = new Set<string>();
  for (let i = 0; i < command.count; i++) {
    let seed = command.seed ?? String(randomInt(1, maxSeed + 1));
    while (seeds.has(seed)) seed = String(randomInt(1, maxSeed + 1));
    seeds.add(seed);
    const id = randomUUID();
    const dir = join(parent, id);
    const stage = mkdtempSync(join(parent, ".pending-"));
    try {
      await generate({ ...command.settings, seed }, stage);
      render(stage);
      const { snapshot, spawn } = receipt(stage);
      const worldHashes = { wld: sha(join(stage, worldFiles.wld)), twld: sha(join(stage, worldFiles.twld)) };
      writeFileSync(join(stage, "snapshot.json"), JSON.stringify({ ...snapshot, worldHashes }));
      renameSync(stage, dir);
      print("PASS: World candidate " + JSON.stringify({
        id, seed, directory: dir,
        snapshot: join(dir, "snapshot.json"), survey: join(dir, "survey.json"),
        map: join(dir, "map.png"), spawn: spawn ? join(dir, "spawn.png") : undefined,
      }));
    } finally {
      rmSync(stage, { recursive: true, force: true });
    }
  }
}

if (import.meta.main) {
  try {
    await runWorldCommand(process.argv.slice(2));
  } catch (error) {
    console.error("FAIL: " + (error instanceof Error ? error.message : String(error)));
    process.exitCode = 1;
  }
}

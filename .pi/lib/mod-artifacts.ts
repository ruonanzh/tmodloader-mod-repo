import { createHash, randomUUID } from "node:crypto";
import { basename, dirname, join, resolve } from "node:path";
import {
  readFileSync,
  readdirSync,
  mkdirSync,
  writeFileSync,
  renameSync,
  rmSync,
} from "node:fs";
import { readPaths } from "./game-paths.ts";
import { buildTml, readTmod, readTmodName, isExcludedInput } from "./tml-build.ts";
import { diagnose, type ItemBinding, type RequiredTexture } from "./tml-diagnostics.ts";
import { buildInputs } from "./build-settings.ts";
import { decodePng, UnsupportedPng } from "./art-png.ts";
import { buildPresetMod, presetModName, presetSnapshot } from "./presets.ts";
import { modSource, project, requirePlain, sha } from "./mod-project.ts";

export { project, requirePlain, sha } from "./mod-project.ts";

export function toolFailure(e: unknown) {
  if (e instanceof Error && e.cause && e.cause !== e) toolFailure(e.cause);
  const code = (e as NodeJS.ErrnoException)?.code;
  if (
    ["EPERM", "EACCES", "ENOSPC", "EIO", "EMFILE", "ETIMEDOUT"].includes(
      String(code),
    ) ||
    /TOOLCHAIN_UNAVAILABLE:|MISSING_DEPENDENCY:|INVALID_HELPER:|HJSON_DEPENDENCY:|STATE_READ:|spawn .*dotnet/.test(
      String(e),
    )
  )
    throw Error("TOOL_FAILURE: " + String(e).slice(-1500), { cause: e });
}
export function files(root: string, source = false) {
  const list: string[] = [];
  function walk(sub: string) {
    const path = join(root, sub);
    if (!requirePlain(path)?.isDirectory()) throw Error("DIRECTORY: " + path);
    for (const f of readdirSync(path).sort()) {
      const rel = sub ? sub + "/" + f : f,
        s = requirePlain(join(root, rel));
      if (source && isExcludedInput(f)) continue;
      if (s?.isDirectory()) walk(rel);
      else if (s?.isFile()) list.push(rel);
      else throw Error("Unexpected entry " + rel);
    }
  }
  walk("");
  return list;
}
export function treeHash(dir: string, list = files(dir)) {
  return createHash("sha256")
    .update(JSON.stringify(list.map((p) => [p, sha(join(dir, p))])))
    .digest("hex");
}
function input(mod: string) {
  const root = modSource(mod);
  if (!root)
    return { kind: "tml" as const, name: presetModName(mod) };
  const inputs = buildInputs(root, files(root, true));
  return {
    kind: "tml" as const,
    name: basename(root),
    root,
    inputs,
    inputHash: treeHash(root, inputs.list),
  };
}
function state(path: string) {
  const requested = resolve(path);
  const mod = project(dirname(dirname(requested)), requested);
  const cwd = dirname(dirname(mod));
  for (const p of ["obj", "obj/validation", "obj/validation/current.json"])
    requirePlain(join(mod, p));
  return { mod, cwd, record: join(mod, "obj/validation/current.json") };
}
function json(path: string) {
  try {
    return JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
  } catch (e) {
    throw Error(path + " " + String(e), { cause: e });
  }
}
function write(record: string, data: unknown) {
  const tmp = record + "." + randomUUID();
  writeFileSync(tmp, JSON.stringify(data, null, 2), { flag: "wx" });
  renameSync(tmp, record);
}

export function checkTextures(
  required: RequiredTexture[],
  packaged: ReadonlySet<string>,
  warnings: string[],
) {
  const errors: string[] = [];
  const lower = new Set([...packaged].map(key => key.toLowerCase()));
  for (const { at, kind, key } of required) {
    const path = key.slice(key.indexOf("/") + 1);
    if (packaged.has(path)) continue;
    if (lower.has(path.toLowerCase())) {
      const warning = at + " texture case mismatch " + key;
      if (!warnings.includes(warning)) warnings.push(warning);
    } else errors.push(at + " Missing " + kind + " texture: " + key);
  }
  return errors;
}

export async function validate(path: string, signal?: AbortSignal) {
  const { mod, cwd, record } = state(path);
  const id = randomUUID(),
    warnings: string[] = [];
  mkdirSync(dirname(record), { recursive: true });
  write(record, { id, ok: false });
  const paths = readPaths(cwd);
  const run = join(dirname(record), id);
  let started = false, passed = false;
  try {
    signal?.throwIfAborted();
    const { kind, name, root, inputs, inputHash } = input(mod);
    const presets = presetSnapshot(mod, signal);
    if (!root && !presets.presetsHash)
      throw Error("Expected source under src/<name>/ or a player or world preset.");
    const { tmlDir, tmlBuild: build } = paths;
    const skipped: string[] = [];
    if (root) {
      for (const f of inputs.list.filter((f) => /\.png$/i.test(f))) {
        try {
          const { rgba } = decodePng(readFileSync(join(root, f)));
          if (!rgba.some((value, index) => index % 4 === 3 && value > 0))
            warnings.push(f + ": All pixels are transparent. Check whether this is intentional.");
        } catch (e) {
          if (e instanceof UnsupportedPng) skipped.push(f);
          else throw Error(f + " " + String(e), { cause: e });
        }
      }
    }
    if (!tmlDir || !paths.tmlAssembly)
      return {
        ok: false,
        text: "PARTIAL: The tool could not build the mod because the tModLoader directory is missing.\nNEXT: Run try_set_game_dir. Run check_runtime with target=tml. If the check passes, run validate_mod again.",
        warnings,
        errors: ["Build skipped"],
      };
    let itemBindings: ItemBinding[] = [];
    let requiredTextures: RequiredTexture[] = [];
    if (root) {
      const diagnostics = await diagnose(root, inputs, tmlDir);
      itemBindings = diagnostics.itemBindings;
      requiredTextures = diagnostics.requiredTextures;
      warnings.push(...diagnostics.warnings);
      if (diagnostics.errors.length) throw Error(diagnostics.errors.join("\n"));
    }
    const loaderHash = sha(join(tmlDir, "tModLoader.dll"));
    const textureKeys = requiredTextures.length ? new Set<string>() : undefined;
    mkdirSync(run);
    started = true;
    const options = { tmlDir, root: run, signal, textureKeys };
    const { artifact, version, log } =
      root && !presets.presetsHash
        ? await buildTml({ ...options, sourceDir: root })
        : await buildPresetMod({ ...options, projectDir: mod, presets });
    signal?.throwIfAborted();
    if (textureKeys) {
      const errors = checkTextures(requiredTextures, textureKeys, warnings);
      if (errors.length)
        return {
          ok: false,
          warnings,
          errors,
          text:
            "FAIL: " + errors.join("\n") +
            "\nNEXT: Add the missing textures or override the corresponding texture properties. Then run validate_mod again.",
        };
    }
    if (!presets.presetsHash && presetSnapshot(mod, signal).presetsHash)
      throw Error("Presets changed during build");
    const artifactHash = sha(artifact);
    const now = input(mod);
    if (
      artifact !== join(options.root, "save", "Mods", name + ".tmod") ||
      now.inputHash !== inputHash ||
      now.name !== name ||
      json(record).id !== id
    )
      throw Error("Validation superseded or source changed");
    const packaged = presets.presetsHash
      ? { players: presets.players, worlds: presets.worlds }
      : undefined;
    write(record, {
      id,
      ok: true,
      kind,
      name,
      mod,
      artifact,
      artifactHash,
      inputHash,
      presetsHash: presets.presetsHash,
      ...packaged,
      itemBindings,
      tmlDir,
      build,
      loaderHash,
      version,
      log,
    });
    passed = true;
    return {
      ok: true,
      ...packaged,
      text:
        "PASS: " +
        JSON.stringify({ kind, name, artifact, artifactHash, version, log }) +
        (packaged
          ? `\nPackaged players: ${packaged.players.length}\nPackaged worlds: ${packaged.worlds.length}`
          : "") +
        (skipped.length ? "\nNOTE: Skipped the transparency check for " + skipped.join(", ") + "." : "") +
        warnings.map((w) => "\nWARN: " + w).join(""),
      errors: [],
      warnings,
    };
  } catch (e) {
    signal?.throwIfAborted();
    toolFailure(e);
    const message = String(e).slice(-5000);
    return {
      ok: false,
      text:
        "FAIL: " +
        message +
        "\nNEXT: Correct the reported problem. Then run validate_mod again.",
      errors: [message],
      warnings,
    };
  } finally {
    if (started && requirePlain(run)?.isDirectory()) {
      for (const dir of ["loader", "src", "home", "temp", "vanilla", "workshop", "local", "roaming"])
        rmSync(join(run, dir), { recursive: true, force: true, maxRetries: 2 });
      const save = join(run, "save");
      if (!passed) rmSync(save, { recursive: true, force: true });
      else {
        rmSync(join(save, "ModSources"), { recursive: true, force: true });
        rmSync(join(save, "Mods", "enabled.json"), { force: true });
      }
    }
  }
}
export class StalePresets extends Error {
  constructor(cause?: unknown) {
    super("Player or world presets have changed since the last build.", { cause });
  }
}

function verifyPresets(mod: string, presetsHash: unknown) {
  let current;
  try {
    current = presetSnapshot(mod);
  } catch (e) {
    toolFailure(e);
    throw new StalePresets(e);
  }
  if (current.presetsHash !== presetsHash) throw new StalePresets();
  return current.presetsHash
    ? { players: current.players, worlds: current.worlds }
    : { players: undefined, worlds: undefined };
}

export async function verified(path: string, { forInstall = false } = {}) {
  const { mod, record, cwd } = state(path),
    paths = readPaths(cwd);
  const r = json(record),
    source = input(mod);
  if (
    !r.ok ||
    r.mod !== mod ||
    r.kind !== source.kind ||
    r.name !== source.name ||
    r.inputHash !== source.inputHash
  )
    throw Error("Revalidate changed input");
  const packaged = forInstall ? verifyPresets(mod, r.presetsHash) : undefined;
  if (r.build !== paths.tmlBuild) throw Error("Build changed");
  if (
    !paths.tmlDir ||
    paths.tmlDir !== r.tmlDir ||
    sha(join(paths.tmlDir, "tModLoader.dll")) !== r.loaderHash
  )
    throw Error("Loader changed");
  if (
    !/^[a-f0-9-]{36}$/.test(r.id) ||
    r.artifact !==
      join(dirname(record), r.id, "save", "Mods", r.name + ".tmod")
  )
    throw Error("Invalid artifact path");
  for (const p of [r.id, r.id + "/save", r.id + "/save/Mods"])
    requirePlain(join(dirname(record), p));
  if (
    sha(r.artifact) !== r.artifactHash ||
    (forInstall ? readTmodName(r.artifact) : readTmod(r.artifact).name) !== r.name
  )
    throw Error("Artifact changed");
  return { ...r, ...source, ...packaged };
}

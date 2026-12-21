import { createHash, randomUUID } from "node:crypto";
import { basename, dirname, join, resolve } from "node:path";
import {
  readFileSync,
  realpathSync,
  lstatSync,
  readdirSync,
  mkdirSync,
  writeFileSync,
  renameSync,
} from "node:fs";
import { readPaths } from "./game-paths.ts";
import { buildTml, readTmod, isExcludedInput } from "./tml-build.ts";
import { diagnose } from "./tml-diagnostics.ts";
import { decodePng } from "./art-png.ts";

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
export function requirePlain(path: string) {
  const s = lstatSync(path, { throwIfNoEntry: false });
  if (s?.isSymbolicLink()) throw Error("LINK: " + path);
  return s;
}
export function project(cwd: string, modDir: string) {
  if (typeof modDir !== "string" || !modDir.trim())
    throw Error("PROJECT: Expected your_mods/<project>");
  const parent = join(resolve(cwd), "your_mods"),
    root = resolve(cwd, modDir);
  if (
    dirname(root) !== parent ||
    !requirePlain(parent)?.isDirectory() ||
    !requirePlain(root)?.isDirectory()
  )
    throw Error("PROJECT: Expected your_mods/<project>");
  // Canonicalize only after rejecting linked projects and linked parents.
  return realpathSync.native(root);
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
export function sha(file: string) {
  if (!requirePlain(file)?.isFile()) throw Error("FILE: " + file);
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}
export function treeHash(dir: string, list = files(dir)) {
  return createHash("sha256")
    .update(JSON.stringify(list.map((p) => [p, sha(join(dir, p))])))
    .digest("hex");
}
function input(mod: string) {
  const src = join(mod, "src");
  if (requirePlain(join(mod, "pack")) || !requirePlain(src)?.isDirectory())
    throw Error(
      "Expected one tModLoader project under src/<name>/. Use the Terraria workspace for resource packs.",
    );
  const names = readdirSync(src);
  if (names.length !== 1)
    throw Error("Expected one src/<name>/ directory");
  const root = join(src, names[0]),
    list = files(root, true);
  return {
    kind: "tml" as const,
    name: names[0],
    root,
    list,
    inputHash: treeHash(root, list),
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
export async function validate(path: string, signal?: AbortSignal) {
  const { mod, cwd, record } = state(path);
  const id = randomUUID(),
    warnings: string[] = [];
  mkdirSync(dirname(record), { recursive: true });
  write(record, { id, ok: false });
  const paths = readPaths(cwd);
  try {
    signal?.throwIfAborted();
    const { kind, name, root, list, inputHash } = input(mod);
    const { tmlDir, tmlBuild: build } = paths;
    const pngs = list.filter((f) => /\.png$/i.test(f));
    for (const f of pngs) {
      try {
        decodePng(readFileSync(join(root, f)));
      } catch (e) {
        throw Error(f + " " + String(e), { cause: e });
      }
    }
    if (!list.includes("build.txt")) throw Error("Missing build.txt");
    if (!tmlDir || !paths.tmlAssembly)
      return {
        ok: false,
        text: "PARTIAL: The tool could not build the mod because the tModLoader directory is missing.\nNEXT: Run try_set_game_dir. Run check_runtime with target=tml. If the check passes, run validate_mod again.",
        warnings,
        errors: ["Build skipped"],
      };
    const diagnostics = await diagnose(root, list, tmlDir);
    const { itemBindings } = diagnostics;
    warnings.push(...diagnostics.warnings);
    if (diagnostics.errors.length) throw Error(diagnostics.errors.join("\n"));
    const loaderHash = sha(join(tmlDir, "tModLoader.dll"));
    const { artifact, version, log } = await buildTml({
      tmlDir,
      sourceDir: root,
      root: join(dirname(record), id),
      signal,
    });
    signal?.throwIfAborted();
    const artifactHash = sha(artifact);
    const now = input(mod);
    if (
      now.inputHash !== inputHash ||
      now.name !== name ||
      json(record).id !== id
    )
      throw Error("Validation superseded or source changed");
    write(record, {
      id,
      ok: true,
      kind,
      name,
      mod,
      artifact,
      artifactHash,
      inputHash,
      itemBindings,
      tmlDir,
      build,
      loaderHash,
      version,
      log,
    });
    return {
      ok: true,
      text:
        "PASS: " +
        JSON.stringify({ kind, name, artifact, artifactHash, version, log }) +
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
  }
}
export async function verified(path: string) {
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
    readTmod(r.artifact).name !== r.name
  )
    throw Error("Artifact changed");
  return { ...r, ...source };
}

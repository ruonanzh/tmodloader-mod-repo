import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { createHash } from "node:crypto";
import { lstatSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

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

export function boundProject(
  ctx: Pick<ExtensionContext, "cwd" | "sessionManager">,
  modDir?: string,
) {
  const entries = ctx.sessionManager.getEntries();
  if (
    entries.some(
      (entry) => entry.type === "custom" && entry.customType === "game-helper",
    )
  ) {
    throw new Error("HELPER_READ_ONLY");
  }
  const entry = entries.findLast(
    (entry) => entry.type === "custom" && entry.customType === "mod",
  );
  const binding =
    entry?.type === "custom"
      ? (entry.data as { modPath?: string } | undefined)?.modPath
      : undefined;
  if (!binding) throw new Error("NO_BOUND_MOD");
  const bound = project(ctx.cwd, binding);
  if (modDir !== undefined && project(ctx.cwd, modDir) !== bound)
    throw new Error("WRONG_MOD");
  return bound;
}

export function sha(file: string) {
  if (!requirePlain(file)?.isFile()) throw Error("FILE: " + file);
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

export function modSource(mod: string) {
  const src = join(mod, "src");
  const stat = requirePlain(src);
  if (!stat) return;
  if (!stat.isDirectory()) throw Error("Expected a directory: " + src);
  const dirs = readdirSync(src)
    .map((name) => join(src, name))
    .filter((path) => requirePlain(path)?.isDirectory());
  if (dirs.length > 1) throw Error("Expected one src/<name>/ directory");
  return dirs[0];
}

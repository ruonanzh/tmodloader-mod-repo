import { readFileSync, realpathSync, statSync } from "node:fs";
import { basename, dirname, join, sep } from "node:path";
import type {
  ApiHost,
  ApiSource,
} from "../../vendor/csharp-game-inspector/lib/host.ts";
import { readPaths } from "./game-paths.ts";

export function requireManagedDir(cwd: string) {
  const { tmlDir, tmlAssembly } = readPaths(cwd);
  if (!tmlDir || !tmlAssembly)
    throw Error(
      "MANAGED_DIR_MISSING: Run try_set_game_dir to locate tModLoader.dll.",
    );
  return { gameDir: tmlDir, managedDir: dirname(tmlAssembly) };
}

const groups = {
  game: ["tModLoader"],
  engine: ["FNA", "ReLogic"],
  hooks: ["TerrariaHooks"],
};
const names = Object.values(groups).flat();
export const groupLabels = [...Object.keys(groups), "all"];

function requested(selector: string | undefined) {
  const key = (selector ?? "game").trim().toLowerCase();
  if (key === "all") return names;
  if (Object.hasOwn(groups, key)) return groups[key as keyof typeof groups];
  const name = names.find((n) => n.toLowerCase() === key.replace(/\.dll$/, ""));
  if (!name)
    throw Error(
      "INVALID_ARGS: Select game, engine, hooks, all or a declared assembly name.",
    );
  return [name];
}

// Read only the active runtime target. Older library versions can remain after an update.
function inventory(cwd: string) {
  const { tmlAssembly } = readPaths(cwd);
  const files = new Map<string, string>();
  const dirs = new Set<string>();
  if (!tmlAssembly) return { files, dirs };
  files.set("tModLoader", tmlAssembly);
  const root = dirname(tmlAssembly);
  const libraries = join(root, "Libraries");
  try {
    const deps = JSON.parse(
      readFileSync(join(root, "tModLoader.deps.json"), "utf8"),
    );
    const packages: Record<string, { runtime?: Record<string, unknown> }> =
      deps.targets[deps.runtimeTarget.name];
    const prefix = realpathSync(libraries) + sep;
    for (const [pkg, entry] of Object.entries(packages)) {
      for (const asset of Object.keys(entry.runtime ?? {})) {
        if (!asset.endsWith(".dll")) continue;
        for (const id of [pkg, pkg.toLowerCase()]) {
          const path = join(libraries, id, asset);
          if (
            !path.startsWith(libraries + sep) ||
            !statSync(path, { throwIfNoEntry: false })?.isFile() ||
            !realpathSync(path).startsWith(prefix)
          )
            continue;
          dirs.add(dirname(path));
          const name = basename(asset, ".dll");
          if (
            names.includes(name) &&
            pkg.split("/")[0] === name &&
            name !== "tModLoader"
          )
            files.set(name, path);
          break;
        }
      }
    }
  } catch {
    // Keep the main assembly available. Report any requested dependency that is missing.
  }
  return { files, dirs };
}

// The two selections of a relationship query share one snapshot. A later call reads fresh paths.
export function createSelector(): ApiHost["selectSources"] {
  let current: ReturnType<typeof inventory> | undefined;
  return (cwd, query, role) => {
    const selected = requested(
      role === "scan" ? query.dll : (query.targetDll ?? query.dll),
    );
    const { files, dirs } = (current ??= inventory(cwd));
    const sources: ApiSource[] = [];
    const notes: string[] = [];
    for (const assembly of selected) {
      const dllPath = files.get(assembly);
      if (!dllPath) {
        notes.push(
          "Missing " + assembly + ".dll in the tModLoader installation.",
        );
        continue;
      }
      const label = Object.entries(groups).find(([, members]) =>
        members.includes(assembly),
      )![0];
      sources.push({
        label,
        assembly,
        dllPath,
        root: dirname(dllPath),
        version: null,
      });
    }
    return {
      requested: selected.length,
      sources,
      notes,
      resolverRoot: files.has("tModLoader")
        ? dirname(files.get("tModLoader")!)
        : undefined,
      resolverDirectories: [...dirs].sort(),
      next: [
        "NEXT: Run try_set_game_dir and check the tModLoader installation.",
      ],
    };
  };
}

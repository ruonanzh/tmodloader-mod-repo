import { join, basename, dirname, resolve, isAbsolute } from "node:path";
import { randomUUID } from "node:crypto";
import {
  mkdirSync,
  lstatSync,
  constants,
  realpathSync,
  type Stats,
  readFileSync,
  writeFileSync,
  renameSync,
  rmSync,
  copyFileSync,
  readdirSync,
} from "node:fs";
import { presetDisplayName } from "./presets.ts";
import { readPaths, saveRoot } from "./game-paths.ts";
import {
  requirePlain,
  sha,
  verified,
  project,
  StalePresets,
} from "./mod-artifacts.ts";
import { readTmod, readTmodName } from "./tml-build.ts";

function child(root: string, name: string) {
  if (
    !name ||
    basename(name) !== name ||
    /[\\/:]/.test(name) ||
    dirname(resolve(root, name)) !== root
  )
    throw Error("Invalid install identity");
  return join(root, name);
}
// Ownership checks and transaction exclusion adapted from AOTA 4d2fb22.
interface InstallRecord {
  name: string;
  installedDir: string;
  hash: string;
  project: string;
  kind: "tml";
}

// Older Windows receipts used the caller's spelling, including short names.
// Accept it only while the plain sibling still resolves to this exact project.
function recordedProject(mod: string, name: string) {
  if (name === basename(mod)) return true;
  if (process.platform !== "win32" || /[. ]$/.test(name)) return false;
  const path = child(dirname(mod), name);
  return requirePlain(path)?.isDirectory() && realpathSync.native(path) === mod;
}

function readRecord(path: string): InstallRecord | null {
  const stat = requirePlain(path);
  if (!stat) return null;
  if (!stat.isFile()) throw Error(`Expected a regular file at ${path}.`);
  try {
    const record = JSON.parse(
      readFileSync(path, "utf8"),
    ) as Partial<InstallRecord>;
    if (
      typeof record.name === "string" &&
      typeof record.installedDir === "string" &&
      typeof record.project === "string" &&
      record.kind === "tml" &&
      typeof record.hash === "string" &&
      /^[a-f0-9]{64}$/.test(record.hash)
    )
      return record as InstallRecord;
  } catch {
    // Preserve the file when it does not contain a readable ownership record.
  }
  throw Error(`Could not read the mod install record at ${path}.`);
}

export class NameConflict extends Error {
  readonly internalName: string;
  readonly suggestedName: string;
  constructor(message: string, internalName: string, suggestedName: string) {
    super(message);
    this.internalName = internalName;
    this.suggestedName = suggestedName;
  }
}

function* workshopNames(root: string): Generator<string> {
  if (!lstatSync(root, { throwIfNoEntry: false })?.isDirectory()) return;
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) yield* workshopNames(path);
    if (entry.isFile() && /\.tmod$/i.test(entry.name)) {
      const name = readTmodName(path);
      if (name) yield name;
    }
  }
}

function checkNames(
  root: string,
  target: string,
  name: string,
  old?: string,
  workshop?: string,
) {
  let conflict =
    target !== old && requirePlain(target)
      ? "Install target occupied: " + target
      : undefined;
  const taken = new Set<string>();
  for (const file of requirePlain(root) ? readdirSync(root) : []) {
    if (!/\.tmod$/i.test(file)) continue;
    const path = child(root, file);
    if (path === old) continue;
    taken.add(file.slice(0, -5));
    if (!requirePlain(path)?.isFile()) continue;
    const internal = path === target ? readTmodName(path) : readTmod(path).name;
    if (internal) taken.add(internal);
    if (internal === name) conflict ??= "Internal name taken: " + file;
  }
  if (workshop && isAbsolute(workshop)) {
    for (const internal of workshopNames(workshop)) {
      taken.add(internal);
      if (internal === name)
        conflict ??= "Internal name taken by a Workshop mod: " + name + ".";
    }
  }
  if (!conflict) return;
  if (old) throw Error(conflict);
  for (let i = 1; ; i++) {
    const suffix = "_pimod" + (i === 1 ? "" : i);
    // readTmodName supports names of up to 127 UTF-8 bytes.
    let prefix = "";
    for (const character of name) {
      if (Buffer.byteLength(prefix + character) + suffix.length > 127) break;
      prefix += character;
    }
    const candidate = prefix + suffix;
    if (
      !taken.has(candidate) &&
      !requirePlain(child(root, candidate + ".tmod"))
    )
      throw new NameConflict(conflict, name, candidate);
  }
}

export class InstallFailure extends Error {
  constructor(
    reason: InstallFailure["reason"],
    message: string,
    cause?: unknown,
  ) {
    super(message, { cause });
    this.reason = reason;
  }
  readonly reason: "NO_TARGET" | "INVALID_ARTIFACTS" | "STALE_PRESETS";
}

function enabledState(root: string, name: string): boolean | null {
  const file = join(root, "enabled.json");
  try {
    const stat = requirePlain(file);
    if (!stat) return false;
    if (!stat.isFile()) return null;
    const names = JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
    return Array.isArray(names) &&
      names.every((item) => typeof item === "string")
      ? names.includes(name)
      : null;
  } catch {
    // The install is already committed. Never repair the player's configuration.
    return null;
  }
}

function installationDisplayName(mod: string, name: string, source?: string) {
  if (!source) return presetDisplayName(mod, name);
  try {
    const build = readFileSync(join(source, "build.txt"), "utf8");
    return build.match(/^\s*displayName[ \t]*=([^\r\n]*)/im)?.[1].trim() || name;
  } catch {
    return name;
  }
}

function installedResult(
  root: string,
  installedPath: string,
  displayName: string,
  { name, players = [], worlds = [] }: {
    name: string;
    players?: readonly string[];
    worlds?: readonly string[];
  },
) {
  const enabled = enabledState(root, name);
  const next =
    enabled === null
      ? "Ask the player to check Manage Mods, enable the mod if needed, and reload mods."
      : enabled
        ? "Ask the player to reload mods to apply the installed version."
        : "Ask the player to enable the mod in Manage Mods and reload mods.";
  const presets =
    players.length || worlds.length
      ? [
          "Bundled players: " + players.length,
          "Bundled worlds: " + worlds.length,
          "These presets are imported when the mod loads. Existing saves are preserved.",
        ]
      : [];
  return {
    ok: true,
    action: "install",
    installed: true,
    verified: true,
    name,
    displayName,
    installedPath,
    enabled,
    text: [
      "PASS: Installed and verified " + name + ".",
      "Display name: " + displayName,
      "Internal name: " + name,
      "Installed path: " + installedPath,
      "Enabled: " + (enabled === null ? "unknown" : enabled ? "yes" : "no"),
      "The tool did not change which mods the player enabled.",
      ...presets,
      "NEXT: " + next,
    ].join("\n"),
  };
}

const installsInProgress = new Set<string>();
export async function install(
  mod: string,
  action: "install" | "uninstall",
  options: { save?: string; beforeReceipt?: () => void } = {},
) {
  mod = project(dirname(dirname(mod)), mod);
  const key = mod.toLowerCase();
  if (installsInProgress.has(key))
    throw Error("An operation for this project is in progress.");
  installsInProgress.add(key);
  try {
    return await transact(mod, action, options);
  } finally {
    installsInProgress.delete(key);
  }
}
async function transact(
  mod: string,
  action: "install" | "uninstall",
  options: { save?: string; beforeReceipt?: () => void } = {},
) {
  const cwd = dirname(dirname(mod));
  const paths = readPaths(cwd),
    receipt = join(mod, ".pi-mod.json");
  const source = requirePlain(mod)!;
  const prior = readRecord(receipt);
  if (!paths.tmlAssembly)
    throw new InstallFailure(
      "NO_TARGET",
      "The recorded game directory is missing or invalid.",
    );
  const next =
    action === "install"
      ? await verified(mod, { forInstall: true }).catch((e) => {
          if (e instanceof StalePresets)
            throw new InstallFailure("STALE_PRESETS", e.message, e);
          throw new InstallFailure("INVALID_ARTIFACTS", String(e), e);
        })
      : undefined;
  if (!next && !prior) throw Error("No installation receipt");
  const displayName = next ? installationDisplayName(mod, next.name, next.root) : "";
  const kind = next?.kind ?? prior!.kind;
  if (kind !== "tml" || requirePlain(join(mod, "pack")))
    throw Error("Package type changed");
  const save = options.save ?? saveRoot();
  if (paths.tmlBranch !== "stable")
    throw Error(
      "Unverified installation root for tModLoader " + paths.tmlBranch,
    );
  const root = paths.tmlRoot;
  const expected = join(save, "tModLoader", "Mods");
  if (
    !root ||
    !isAbsolute(root) ||
    root !== expected ||
    (paths.modInstallDir !== undefined && paths.modInstallDir !== root)
  )
    throw new InstallFailure("NO_TARGET", "Recheck install root");
  if (!requirePlain(paths.tmlAssembly)?.isFile())
    throw new InstallFailure("NO_TARGET", "Recheck game paths");
  requirePlain(save);
  requirePlain(dirname(root));
  requirePlain(root);
  let old: string | undefined;
  if (prior) {
    if (
      !recordedProject(mod, prior.project) ||
      prior.installedDir !== prior.name + ".tmod"
    )
      throw Error("Receipt mismatch");
    old = child(root, prior.installedDir);
    if (sha(old) !== prior.hash || readTmod(old).name !== prior.name)
      throw Error("Installed copy changed");
  }
  const projectName = prior?.project ?? basename(mod);
  const target = next ? child(root, next.name + ".tmod") : undefined;
  if (target) checkNames(root, target, next.name, old, paths.tmlWorkshopDir);
  mkdirSync(root, { recursive: true });
  const id = randomUUID(),
    stage = join(root, ".stage-" + id),
    backup = join(root, ".previous-" + id),
    tmp = receipt + "." + id;
  // Only track exclusive creations. Never recursively delete an occupied staging path.
  const owned = new Map<string, Stats>();
  function remember(path: string) {
    const stat = requirePlain(path);
    if (!stat) throw Error("Installed copy changed");
    owned.set(path, stat);
  }
  function matches(path: string, currentPath = path): boolean {
    const original = owned.get(path);
    const current = requirePlain(currentPath);
    return (
      !!original &&
      !!current &&
      original.ino === current.ino &&
      original.dev === current.dev &&
      current.isFile() &&
      original.size === current.size &&
      original.mtimeMs === current.mtimeMs
    );
  }
  let moved = false,
    placed = false;
  try {
    if (target) {
      copyFileSync(next.artifact, stage, constants.COPYFILE_EXCL);
      remember(stage);
      if (sha(stage) !== next.artifactHash)
        throw Error("Staged digest mismatch");
      writeFileSync(
        tmp,
        JSON.stringify(
          {
            project: projectName,
            kind,
            name: next.name,
            installedDir: basename(target),
            hash: next.artifactHash,
          },
          null,
          2,
        ),
        { flag: "wx" },
      );
      remember(tmp);
    }
    if (old) {
      renameSync(old, backup);
      moved = true;
    }
    if (target) {
      renameSync(stage, target);
      placed = true;
    }
    options.beforeReceipt?.();
    const current = requirePlain(mod);
    if (
      !current?.isDirectory() ||
      current.ino !== source.ino ||
      current.dev !== source.dev ||
      JSON.stringify(readRecord(receipt)) !== JSON.stringify(prior)
    )
      throw Error("Receipt mismatch");
    if (moved && sha(backup) !== prior!.hash)
      throw Error("Installed copy changed");
    if (target) {
      if (!matches(tmp)) throw Error("Receipt mismatch");
      if (
        !matches(stage, target) ||
        sha(target) !== next.artifactHash ||
        readTmod(target).name !== next.name
      )
        throw Error("Installed copy changed");
      renameSync(tmp, receipt);
    } else rmSync(receipt);
  } catch (e) {
    // AOTA 4d2fb22: never overwrite a newly occupied path during rollback.
    try {
      if (placed && target && requirePlain(target)) {
        if (
          requirePlain(stage) ||
          !matches(stage, target) ||
          sha(target) !== next.artifactHash
        )
          throw Error("Installed copy changed");
        renameSync(target, stage);
      }
      if (old && moved) {
        if (requirePlain(old)) throw Error("Install target occupied: " + old);
        renameSync(backup, old);
      }
    } catch {
      const recovery = moved
        ? "Inspect the preserved copy at " +
          backup +
          " and restore it to " +
          old +
          " without overwriting other files."
        : "Inspect the changed installation at " + target + " before retrying.";
      return {
        ok: false,
        reason: "RESTORE_FAILED",
        text: "FAIL: Could not roll back the installation.\nNEXT: " + recovery,
      };
    } finally {
      // A secondary cleanup error must not hide the recovery path.
      for (const path of owned.keys()) {
        try {
          if (!matches(path)) continue;
          rmSync(path);
        } catch {
          // Keep the original transaction error.
        }
      }
    }
    throw e;
  }
  if (moved) {
    try {
      rmSync(backup, { force: true });
    } catch {
      return {
        ok: false,
        installed: Boolean(target),
        reason: target ? "INSTALL_CLEANUP" : "UNINSTALL_CLEANUP",
        text:
          "PARTIAL: " +
          (target ? "Installed " + target : "Removed " + old) +
          ". Could not delete the backup at " +
          backup +
          ".\nNEXT: Check write access to the directory that contains the backup. Confirm that the reported path identifies the backup before cleanup.",
      };
    }
  }
  if (target) return installedResult(root, target, displayName, next);
  return {
    ok: true,
    text:
      "PASS: Removed " +
      old +
      ". The tool did not change which mods the player enabled.",
  };
}

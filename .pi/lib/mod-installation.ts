import { join, basename, dirname, resolve, isAbsolute } from "node:path";
import {
  mkdirSync,
  mkdtempSync,
  lstatSync,
  constants,
  realpathSync,
  readFileSync,
  writeFileSync,
  renameSync,
  rmSync,
  copyFileSync,
  readdirSync,
} from "node:fs";
import { presetDisplayName, presetModName } from "./presets.ts";
import { modSource } from "./mod-project.ts";
import { readPaths, saveRoot } from "./game-paths.ts";
import {
  requirePlain,
  verified,
  project,
  StalePresets,
} from "./mod-artifacts.ts";
import { readTmodName } from "./tml-build.ts";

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

type InstallRecord = {
  name: string;
  installedDir: string;
  project: string;
  kind: "tml";
};

// Older Windows receipts can use a different spelling of this project.
function recordedProject(mod: string, name: string) {
  if (name === basename(mod)) return true;
  if (process.platform !== "win32" || /[. ]$/.test(name)) return false;
  const path = child(dirname(mod), name);
  return requirePlain(path)?.isDirectory() && realpathSync.native(path) === mod;
}

function readRecord(mod: string, path: string): InstallRecord | undefined {
  const stat = requirePlain(path);
  if (!stat) return;
  if (!stat.isFile()) throw Error(`Expected a regular file at ${path}.`);
  const r = JSON.parse(readFileSync(path, "utf8"));
  if (
    r?.kind !== "tml" ||
    typeof r.name !== "string" ||
    !r.name ||
    typeof r.project !== "string" ||
    !recordedProject(mod, r.project) ||
    typeof r.installedDir !== "string" ||
    !r.installedDir.startsWith(r.name) ||
    !/^(?:_pimod(?:[1-9][0-9]*)?)?\.tmod$/.test(
      r.installedDir.slice(r.name.length),
    )
  )
    throw Error("Receipt mismatch");
  return r;
}

export class NameConflict extends Error {
  readonly internalName: string;
  readonly suggestedName: string;
  constructor(name: string, suggestedName: string) {
    super(`Internal name ${name} is already in use.`);
    this.internalName = name;
    this.suggestedName = suggestedName;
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

// Match tML discovery: local files at the top level, Workshop files in subdirectories.
function* identities(
  root: string,
  recursive = false,
): Generator<[string, string]> {
  if (!lstatSync(root, { throwIfNoEntry: false })?.isDirectory()) return;
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const file = join(root, entry.name);
    if (recursive && entry.isDirectory()) yield* identities(file, true);
    if (!entry.isFile() || !/\.tmod$/i.test(entry.name)) continue;
    const name = readTmodName(file);
    if (name) yield [file, name];
  }
}

function available(root: string, base: string, taken?: Set<string>) {
  for (let n = 0; ; n++) {
    const suffix = n ? "_pimod" + (n === 1 ? "" : n - 1) : "";
    let stem = base;
    // Only an internal name must fit the 127-byte name field.
    if (taken) {
      stem = "";
      for (const char of base) {
        if (Buffer.byteLength(stem + char + suffix) > 127) break;
        stem += char;
      }
    }
    const candidate = stem + suffix;
    if (taken?.has(candidate)) continue;
    if (!lstatSync(child(root, candidate + ".tmod"), { throwIfNoEntry: false }))
      return candidate;
  }
}

function destination(
  root: string,
  name: string,
  prior?: InstallRecord,
  workshop?: string,
) {
  const recorded = prior && child(root, prior.installedDir);
  const local = new Map(identities(root));
  const old =
    recorded && local.get(recorded) === prior?.name ? recorded : undefined;
  if (old) local.delete(old);
  const taken = new Set(local.values());
  const localConflict = taken.has(name);
  const subscribed = new Set<string>();
  if (workshop && isAbsolute(workshop))
    for (const [, id] of identities(workshop, true)) subscribed.add(id);
  const shared = subscribed.has(name);
  if (!prior && (localConflict || shared)) {
    for (const id of subscribed) taken.add(id);
    throw new NameConflict(name, available(root, name, taken));
  }
  if (localConflict) throw Error(`Internal name ${name} is already in use.`);
  const reuse =
    recorded &&
    prior.name === name &&
    (old || !lstatSync(recorded, { throwIfNoEntry: false }));
  const target = reuse
    ? recorded
    : child(root, available(root, name) + ".tmod");
  return { old, target, shared };
}

export function newModNameConflict(mod: string): NameConflict | undefined {
  try {
    if (readRecord(mod, join(mod, ".pi-mod.json"))) return;
    const { tmlRoot, tmlBranch, tmlWorkshopDir } = readPaths(dirname(dirname(mod)));
    if (tmlBranch !== "stable" || !tmlRoot || !isAbsolute(tmlRoot)) return;
    const source = modSource(mod);
    const name = source ? basename(source) : presetModName(mod);
    destination(tmlRoot, name, undefined, tmlWorkshopDir);
  } catch (error) {
    // An unavailable installation must not invalidate a successful build.
    if (error instanceof NameConflict) return error;
  }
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
    return (
      build.match(/^\s*displayName[ \t]*=([^\r\n]*)/im)?.[1].trim() || name
    );
  } catch {
    return name;
  }
}

type Options = { save?: string; beforeReceipt?: () => void };
const installsInProgress = new Set<string>();

export async function install(mod: string, options: Options = {}) {
  mod = project(dirname(dirname(mod)), mod);
  const key = mod.toLowerCase();
  if (installsInProgress.has(key))
    throw Error("An operation for this project is in progress.");
  installsInProgress.add(key);
  try {
    return await installProject(mod, options);
  } finally {
    installsInProgress.delete(key);
  }
}

async function installProject(mod: string, options: Options) {
  const cwd = dirname(dirname(mod));
  const paths = readPaths(cwd);
  if (!paths.tmlAssembly)
    throw new InstallFailure(
      "NO_TARGET",
      "The recorded game directory is missing or invalid.",
    );
  const save = options.save ?? saveRoot();
  const root = paths.tmlRoot;
  if (paths.tmlBranch !== "stable")
    throw Error(
      "Unverified installation root for tModLoader " + paths.tmlBranch,
    );
  if (
    !root ||
    !isAbsolute(root) ||
    root !== join(save, "tModLoader", "Mods") ||
    (paths.modInstallDir !== undefined && paths.modInstallDir !== root)
  )
    throw new InstallFailure("NO_TARGET", "Recheck install root");
  requirePlain(save);
  requirePlain(dirname(root));
  requirePlain(root);
  const next = await verified(mod, { forInstall: true }).catch((e) => {
    if (e instanceof StalePresets)
      throw new InstallFailure("STALE_PRESETS", e.message, e);
    throw new InstallFailure("INVALID_ARTIFACTS", String(e), e);
  });
  const { name, players = [], worlds = [] } = next;
  const displayName = installationDisplayName(mod, name, next.root);
  const receipt = join(mod, ".pi-mod.json");
  const prior = readRecord(mod, receipt);
  const { old, target, shared } = destination(
    root,
    name,
    prior,
    paths.tmlWorkshopDir,
  );
  const record: InstallRecord = {
    project: prior?.project ?? basename(mod),
    kind: "tml",
    name,
    installedDir: basename(target),
  };
  mkdirSync(root, { recursive: true });
  // Stage on the same volume as the game. Only a file with the recorded
  // internal name can be replaced. Keep it until the workspace record commits.
  const temp = mkdtempSync(join(root, ".stage-"));
  const stage = join(temp, "new"),
    backup = join(temp, "old"),
    tmp = receipt + "." + basename(temp);
  let moved = false,
    placed = false,
    prepared = false;
  try {
    copyFileSync(next.artifact, stage, constants.COPYFILE_EXCL);
    writeFileSync(tmp, JSON.stringify(record, null, 2), { flag: "wx" });
    prepared = true;
    if (old) {
      renameSync(old, backup);
      moved = true;
    }
    if (lstatSync(target, { throwIfNoEntry: false }))
      throw Error("Install target occupied: " + target);
    renameSync(stage, target);
    placed = true;
    options.beforeReceipt?.();
    if (readTmodName(target) !== name) throw Error("Installed copy changed");
    renameSync(tmp, receipt);
    prepared = false;
  } catch (e) {
    // If another mod claimed the path, leave both it and the backup alone.
    try {
      if (placed && requirePlain(target)) {
        if (readTmodName(target) !== name)
          throw Error("Installed copy changed");
        renameSync(target, stage);
      }
      if (moved && old) {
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
    }
    rmSync(temp, { recursive: true, force: true });
    throw e;
  } finally {
    if (prepared) rmSync(tmp, { force: true });
  }
  const enabled = enabledState(root, name);
  const lines = [
    "PASS: Installed " + name + ".",
    "Display name: " + displayName,
    "Internal name: " + name,
    "Installed path: " + target,
    "Enabled: " + (enabled === null ? "unknown" : enabled ? "yes" : "no"),
  ];
  if (players.length || worlds.length)
    lines.push(
      "Bundled players: " + players.length,
      "Bundled worlds: " + worlds.length,
      "These presets are imported when the mod loads. Existing saves are preserved.",
    );
  if (record.installedDir !== name + ".tmod")
    lines.push(
      "NOTE: The original filename was taken. The internal name is unchanged.",
    );
  if (shared)
    lines.push(
      `WARN: A Workshop mod also uses the internal name ${name}. tModLoader may load a different version.`,
    );
  try {
    rmSync(temp, { recursive: true, force: true });
  } catch {
    return {
      ok: false,
      installed: true,
      reason: "INSTALL_CLEANUP",
      text:
        "PARTIAL: Installed " +
        target +
        ". Could not delete the backup at " +
        backup +
        ".\nNEXT: Check write access to the directory that contains the backup. Confirm that the reported path identifies the backup before cleanup.",
    };
  }
  return {
    ok: true,
    installed: true,
    verified: true,
    name,
    displayName,
    installedPath: target,
    enabled,
    text: lines.join("\n"),
  };
}

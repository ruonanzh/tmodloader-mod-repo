import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  constants,
  copyFileSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { modSource, project, requirePlain, sha } from "./mod-project.ts";
import { buildSettings } from "./build-settings.ts";
import { buildTml } from "./tml-build.ts";

const importerName = "AutoPresetImport.cs";
const importerPath = fileURLToPath(
  new URL(`../../tools/presets/${importerName}`, import.meta.url),
);

const kinds = {
  player: {
    directory: "players",
    group: "Players",
    extensions: ["plr", "tplr"],
  },
  world: { directory: "worlds", group: "Worlds", extensions: ["wld", "twld"] },
} as const;
type Kind = keyof typeof kinds;
type Preset = {
  id: string;
  kind: Kind;
  files: { path: string; entry: string; digest: string }[];
};

const digest = (input: string | Buffer) =>
  createHash("sha256").update(input).digest("hex");

function folders(parent: string) {
  const stat = requirePlain(parent);
  if (!stat) return [];
  assert.ok(stat.isDirectory(), "Expected a directory: " + parent);
  return readdirSync(parent)
    .sort()
    .filter((name) => requirePlain(join(parent, name))?.isDirectory());
}

function safeId(id: unknown): id is string {
  return (
    typeof id === "string" &&
    /^[a-z0-9][a-z0-9_-]*$/i.test(id) &&
    !/^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/i.test(id)
  );
}

function readPreset(
  dir: string,
  kind: Kind,
  folderId?: string,
): Preset | undefined {
  if (!requirePlain(dir)?.isDirectory()) return;
  const manifestPath = join(dir, `project.${kind}.json`);
  const stat = requirePlain(manifestPath);
  if (!stat) return;
  assert.ok(stat.isFile(), "Expected a preset manifest: " + manifestPath);
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  assert.ok(
    manifest && typeof manifest === "object",
    "Invalid preset manifest: " + manifestPath,
  );

  const id =
    folderId ?? (safeId(manifest.candidateId) ? manifest.candidateId : "world");
  assert.ok(safeId(id), "Unsafe preset ID: " + manifestPath);
  const { group, extensions } = kinds[kind];
  assert.ok(
    requirePlain(join(dir, "working"))?.isDirectory(),
    "Missing working directory: " + dir,
  );
  const files = extensions.map((ext) => {
    const relative = `working/${kind}.${ext}`;
    assert.equal(
      manifest.working?.[ext],
      relative,
      "Unexpected working path: " + manifestPath,
    );
    const path = join(dir, relative);
    const file = requirePlain(path);
    assert.ok(
      file?.isFile() && file.size > 0,
      "Missing or empty working file: " + path,
    );
    return { path, entry: `Presets/${group}/${id}.${ext}`, digest: sha(path) };
  });
  return { id, kind, files };
}

export function presetSnapshot(projectDir: string, signal?: AbortSignal) {
  const presets: Preset[] = [];
  for (const kind of ["player", "world"] as const) {
    const parent = join(projectDir, kinds[kind].directory);
    for (const id of folders(parent)) {
      signal?.throwIfAborted();
      const preset = readPreset(join(parent, id), kind, id);
      if (preset) presets.push(preset);
    }
  }
  signal?.throwIfAborted();
  const legacy = readPreset(join(projectDir, "world"), "world");
  if (legacy) presets.push(legacy);
  const ids = new Set<string>();
  for (const { kind, id } of presets) {
    const key = kind + "/" + id.toLowerCase();
    assert.ok(!ids.has(key), "Duplicate preset ID: " + id);
    ids.add(key);
  }
  const files = presets.flatMap((preset) => preset.files);
  const expected = new Map(files.map((file) => [file.entry, file.digest]));
  const presetsHash = files.length
    ? digest(JSON.stringify([...expected].sort()))
    : undefined;
  const players = presets
    .filter((preset) => preset.kind === "player")
    .map((preset) => preset.id)
    .sort();
  const worlds = presets
    .filter((preset) => preset.kind === "world")
    .map((preset) => preset.id)
    .sort();
  return { files, expected, presetsHash, players, worlds };
}

function shellName(label: string) {
  const safe = label.replace(/[^a-z0-9_]+/gi, "_");
  // Keep generated names stable across rebuilds.
  if (safe === label && safe.length <= 100 && !safe.includes("__"))
    return "Presets_" + safe;
  return `Presets_${safe.slice(0, 100)}__${digest(label).slice(0, 12)}`;
}

export function presetDisplayName(mod: string, name: string) {
  return basename(mod).replace(/[\r\n\u2028\u2029]/g, " ").trim() || name;
}

export function presetModName(mod: string) {
  const file = join(mod, "preset-name.txt");
  const stat = requirePlain(file);
  if (!stat) return shellName(basename(mod));
  assert.ok(stat.isFile(), "Expected a regular file: preset-name.txt");
  const name = readFileSync(file, "utf8").trim();
  assert.ok(
    safeId(name) && /^[A-Za-z][A-Za-z0-9_]*$/.test(name),
    "Invalid internal name in preset-name.txt",
  );
  return name;
}

export async function buildPresetMod({
  projectDir,
  tmlDir,
  root,
  signal,
  presets,
  textureKeys,
}: {
  projectDir: string;
  tmlDir: string;
  root: string;
  signal?: AbortSignal;
  presets?: ReturnType<typeof presetSnapshot>;
  textureKeys?: Set<string>;
}) {
  signal?.throwIfAborted();
  const requested = resolve(projectDir);
  const mod = project(dirname(dirname(requested)), requested);
  const selected = presets ?? presetSnapshot(mod, signal);
  assert.ok(selected.presetsHash, "No player or world presets found");
  const sourceDir = modSource(mod);
  const name = sourceDir ? basename(sourceDir) : presetModName(mod);

  function prepareSource(stage: string) {
    if (sourceDir) {
      const { noCompile, ignores } = buildSettings(stage);
      if (noCompile) throw Error("noCompile prevents the preset importer from compiling.");
      if (ignores(importerName)) throw Error("buildIgnore excludes AutoPresetImport.cs.");
    } else {
      const title = presetDisplayName(mod, name);
      writeFileSync(
        join(stage, "build.txt"),
        `displayName = ${title}\nauthor = Player\nversion = 0.1\n`,
        { flag: "wx" },
      );
      writeFileSync(
        join(stage, name + ".cs"),
        `using Terraria.ModLoader;\n\nnamespace ${name};\n\npublic sealed class ${name} : Mod { }\n`,
        { flag: "wx" },
      );
    }
    assert.ok(
      !readdirSync(stage).some(
        (file) => file.toLowerCase() === importerName.toLowerCase(),
      ),
      "Reserved preset importer already exists: " + importerName,
    );
    copyFileSync(
      importerPath,
      join(stage, importerName),
      constants.COPYFILE_EXCL,
    );
    for (const file of selected.files) {
      signal?.throwIfAborted();
      const dest = join(stage, file.entry);
      mkdirSync(dirname(dest), { recursive: true });
      try {
        copyFileSync(file.path, dest, constants.COPYFILE_EXCL);
      } catch (cause) {
        if ((cause as NodeJS.ErrnoException).code === "EEXIST")
          throw new Error(
            "Reserved preset resource already exists: " + file.entry,
            { cause },
          );
        throw cause;
      }
    }
  }

  const source = sourceDir ? { sourceDir } : { name };
  const result = await buildTml({
    ...source,
    root,
    tmlDir,
    signal,
    prepareSource,
    expectedPresets: selected.expected,
    textureKeys,
  });
  const now = presetSnapshot(mod, signal);
  assert.equal(
    now.presetsHash,
    selected.presetsHash,
    "Presets changed during build",
  );
  return {
    ...result,
    name,
    presetsHash: selected.presetsHash,
    players: selected.players,
    worlds: selected.worlds,
  };
}

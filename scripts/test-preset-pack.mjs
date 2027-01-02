import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import test from "node:test";

const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const importerName = "AutoPresetImport.cs";
const importer = () =>
  readFileSync(new URL(`../tools/presets/${importerName}`, import.meta.url));
const presetsUrl = new URL("../.pi/lib/presets.ts", import.meta.url).href;
const key = Symbol.for("test-preset-pack.build");
const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "./tml-build.ts" && context.parentURL === presetsUrl) {
      return {
        shortCircuit: true,
        url:
          "data:text/javascript," +
          encodeURIComponent(`
        const fake = globalThis[Symbol.for("test-preset-pack.build")];
        export const { buildTml } = fake;
      `),
      };
    }
    return nextResolve(specifier, context);
  },
});

let inspectBuild;
let calls = 0;
globalThis[key] = {
  async buildTml({
    root,
    sourceDir,
    name = basename(sourceDir),
    prepareSource,
    expectedPresets,
  }) {
    calls++;
    const src = join(root, "src", name);
    mkdirSync(src, { recursive: true });
    if (sourceDir) cpSync(sourceDir, src, { recursive: true });
    prepareSource(src);
    inspectBuild?.({ src, name, sourceDir });
    assert.ok(expectedPresets instanceof Map && expectedPresets.size > 0);
    for (const [path, digest] of expectedPresets) {
      assert.equal(hash(readFileSync(join(src, path))), digest, path);
    }
    return {
      artifact: join(root, name + ".tmod"),
      version: "2026.1.0",
      log: join(root, "out.log"),
    };
  },
};
const { buildPresetMod } = await import("../.pi/lib/presets.ts");
test.after(() => {
  hook.deregister();
  delete globalThis[key];
});

function setup(t, label = "Cove") {
  const cwd = mkdtempSync(join(tmpdir(), "preset-pack-"));
  const projectDir = join(cwd, "your_mods", label);
  mkdirSync(projectDir, { recursive: true });
  t.after(() => {
    inspectBuild = undefined;
    rmSync(cwd, { recursive: true, force: true });
  });
  return {
    projectDir,
    pack: (build = "build", signal) =>
      buildPresetMod({
        projectDir,
        root: join(cwd, build),
        tmlDir: join(cwd, "loader"),
        signal,
      }),
  };
}

function pair(projectDir, kind, folder, meta = {}) {
  const [family, exts] =
    kind === "player"
      ? ["players", ["plr", "tplr"]]
      : ["worlds", ["wld", "twld"]];
  const dir =
    kind === "world" && folder === "world"
      ? join(projectDir, folder)
      : join(projectDir, family, folder);
  mkdirSync(join(dir, "working"), { recursive: true });
  const working = {};
  for (const ext of exts) {
    const file = `working/${kind}.${ext}`;
    working[ext] = file;
    writeFileSync(join(dir, file), `${folder} ${ext}`);
  }
  const manifest = join(dir, `project.${kind}.json`);
  writeFileSync(
    manifest,
    JSON.stringify({
      version: 1,
      name: "Same title",
      player: { name: "Same title" },
      ...(kind === "player"
        ? { id: folder }
        : folder === "world"
          ? {}
          : { candidateId: folder }),
      working,
      ...meta,
    }),
  );
  return { dir, manifest, working };
}

const worldId = "3c73a2c1-2b3e-4150-b26c-b91ef4931a96";
const otherWorldId = "e98a7532-e09e-4e54-977d-d74d9c7b0ccb";

test("pure projects package stable IDs using a staged shell with or without src", async (t) => {
  const { projectDir, pack } = setup(t);
  pair(projectDir, "player", "scout");
  pair(projectDir, "player", "knight", { version: 7 });
  const selected = pair(projectDir, "world", worldId, {
    hashes: { wld: "stale", twld: "stale" },
  });
  pair(projectDir, "world", "world", { candidateId: otherWorldId });
  mkdirSync(join(projectDir, "players", ".player-temp", "working"), {
    recursive: true,
  });
  mkdirSync(join(selected.dir, "original"));
  writeFileSync(join(selected.dir, "original", "world.wld"), "original");
  mkdirSync(join(selected.dir, "view"));
  mkdirSync(join(projectDir, ".preview"));
  inspectBuild = ({ src, name, sourceDir }) => {
    assert.equal(sourceDir, undefined);
    assert.deepEqual(readFileSync(join(src, importerName)), importer());
    assert.equal(
      readFileSync(join(src, "build.txt"), "utf8"),
      "displayName = Cove\nauthor = Player\nversion = 0.1\n",
    );
    assert.match(
      readFileSync(join(src, name + ".cs"), "utf8"),
      /class .* : Mod/,
    );
    assert.deepEqual(readdirSync(join(src, "Presets", "Players")).sort(), [
      "knight.plr",
      "knight.tplr",
      "scout.plr",
      "scout.tplr",
    ]);
    assert.deepEqual(readdirSync(join(src, "Presets", "Worlds")).sort(), [
      worldId + ".twld",
      worldId + ".wld",
      otherWorldId + ".twld",
      otherWorldId + ".wld",
    ]);
    assert.equal(
      readFileSync(join(src, "Presets", "Worlds", worldId + ".wld"), "utf8"),
      worldId + " wld",
    );
  };
  const first = await pack();
  assert.match(first.name, /^Presets_Cove$/);
  assert.deepEqual(first.players, ["knight", "scout"]);
  assert.deepEqual(first.worlds, [worldId, otherWorldId]);
  assert.match(first.presetsHash, /^[a-f0-9]{64}$/);
  assert.ok(!existsSync(join(projectDir, "src")));
  mkdirSync(join(projectDir, "src"));
  const second = await pack("build2");
  assert.equal(second.name, first.name);
  assert.equal(second.presetsHash, first.presetsHash);
  assert.deepEqual(readdirSync(join(projectDir, "src")), []);
  writeFileSync(join(projectDir, "src", ".DS_Store"), "stray file");
  assert.equal((await pack("build3")).name, first.name);
  assert.deepEqual(readdirSync(join(projectDir, "src")), [".DS_Store"]);
});

test("safe folder IDs select the files even when a manifest records the former ID", async (t) => {
  const { projectDir, pack } = setup(t);
  pair(projectDir, "player", "Ally", { id: "scout" });
  pair(projectDir, "world", "old-stronghold", { candidateId: worldId });
  pair(projectDir, "world", "world", { candidateId: "unsafe/id" });
  const result = await pack();
  assert.deepEqual(result.players, ["Ally"]);
  assert.deepEqual(result.worlds, ["old-stronghold", "world"]);
  pair(projectDir, "player", "unsafe id");
  await assert.rejects(pack("invalid"), /unsafe preset id/i);
});

test("mixed projects keep their identity, C# and resources while updates change the preset hash", async (t) => {
  const { projectDir, pack } = setup(t);
  const world = pair(projectDir, "world", "world");
  const srcDir = join(projectDir, "src", "Coast");
  mkdirSync(join(srcDir, "Presets"), { recursive: true });
  writeFileSync(join(srcDir, "Coast.cs"), "existing code");
  writeFileSync(join(srcDir, "build.txt"), "existing build metadata");
  writeFileSync(join(srcDir, "Presets", "Notes.txt"), "existing resource");
  inspectBuild = ({ src, name }) => {
    assert.equal(name, "Coast");
    assert.deepEqual(readFileSync(join(src, importerName)), importer());
    assert.equal(readFileSync(join(src, "Coast.cs"), "utf8"), "existing code");
    assert.equal(
      readFileSync(join(src, "build.txt"), "utf8"),
      "existing build metadata",
    );
    assert.equal(
      readFileSync(join(src, "Presets", "Notes.txt"), "utf8"),
      "existing resource",
    );
  };
  const first = await pack();
  assert.deepEqual(first.worlds, ["world"]);
  writeFileSync(join(world.dir, world.working.twld), "edited");
  const second = await pack("new-build");
  assert.equal(second.name, first.name);
  assert.notEqual(second.presetsHash, first.presetsHash);
  assert.deepEqual(readdirSync(join(srcDir, "Presets")), ["Notes.txt"]);
  assert.ok(!existsSync(join(srcDir, importerName)));
});

test("reject absent, incomplete or redirected working pairs before compiling", async (t) => {
  const { projectDir, pack } = setup(t);
  const before = calls;
  await assert.rejects(pack(), /no.*presets?/i);
  const player = pair(projectDir, "player", "scout");
  const sidecar = join(player.dir, player.working.tplr);
  rmSync(sidecar);
  await assert.rejects(pack(), /working.*\.tplr/i);
  writeFileSync(sidecar, "");
  await assert.rejects(pack(), /working.*\.tplr/i);
  if (process.platform !== "win32") {
    rmSync(sidecar);
    symlinkSync(join(player.dir, player.working.plr), sidecar);
    await assert.rejects(pack(), /LINK.*\.tplr/i);
  }
  const manifest = JSON.parse(readFileSync(player.manifest, "utf8"));
  manifest.working.tplr = "original/player.tplr";
  writeFileSync(player.manifest, JSON.stringify(manifest));
  await assert.rejects(pack(), /working path/i);
  assert.equal(calls, before);
});

test("reject a claimed managed resource and changes during compilation", async (t) => {
  const { projectDir, pack } = setup(t);
  const player = pair(projectDir, "player", "scout");
  const managed = join(projectDir, "src", "Coast", "Presets", "Players");
  const collision = join(managed, "scout.plr");
  mkdirSync(managed, { recursive: true });
  writeFileSync(collision, "existing resource");
  await assert.rejects(pack(), /reserved preset resource/i);
  assert.equal(readFileSync(collision, "utf8"), "existing resource");
  rmSync(collision);
  await pack("compatible-directory");
  inspectBuild = () =>
    writeFileSync(
      join(player.dir, player.working.plr),
      "edited while building",
    );
  await assert.rejects(pack("new-build"), /presets.*changed/i);
});

test("reject a case-insensitive collision with the generated importer", async (t) => {
  const { projectDir, pack } = setup(t);
  pair(projectDir, "player", "scout");
  const srcDir = join(projectDir, "src", "Coast");
  mkdirSync(srcDir, { recursive: true });
  const collision = join(srcDir, "AUTOPRESETIMPORT.cs");
  writeFileSync(collision, "existing code");
  await assert.rejects(pack(), /reserved preset importer/i);
  assert.equal(readFileSync(collision, "utf8"), "existing code");
});

test("only effective build settings that skip the preset importer stop packaging", async t => {
  const { projectDir, pack } = setup(t);
  pair(projectDir, "player", "scout");
  const src = join(projectDir, "src", "Coast");
  mkdirSync(src, {recursive:true});
  const build = join(src, "build.txt");
  for (const [i, rule] of ["AutoPresetImport.cs", "other, auto*.CS", "AutoPresetImport.c?"].entries()) {
    writeFileSync(build, "buildIgnore = " + rule);
    await assert.rejects(pack("excluded" + i), /buildIgnore excludes AutoPresetImport.cs/);
  }
  writeFileSync(build, "noCompile = TRUE");
  await assert.rejects(pack("precompiled"), /noCompile prevents/);
  writeFileSync(build, "noCompile = true\nnoCompile = false\nbuildIgnore = *.cs\nbuildIgnore = Other.cs, sub/*.cs");
  await pack("fixed");
});

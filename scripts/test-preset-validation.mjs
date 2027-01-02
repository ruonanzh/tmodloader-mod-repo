import { boundSession } from "./fixtures/bound-session.mjs";
import assert from "node:assert/strict";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { test } from "node:test";
import { isExcludedInput, readTmod, readTmodName } from "../.pi/lib/tml-build.ts";
import { encodePng } from "../.pi/lib/art-png.ts";
import { tmodBytes } from "./fixtures/tmod.mjs";

let onBuild;
let diagnosed;
let diagnosticErrors = [];
const requiredTextures = [];
const textureKeys = new Set();
const key = Symbol.for("test-preset-validation.dependencies");
globalThis[key] = {
  isExcludedInput,
  readTmod,
  readTmodName,
  async buildTml({ root, sourceDir, name = basename(sourceDir), prepareSource, textureKeys: keys }) {
    const stage = join(root, "src", name);
    mkdirSync(stage, { recursive: true });
    if (sourceDir) cpSync(sourceDir, stage, { recursive: true });
    prepareSource?.(stage);
    onBuild?.({ name, stage });
    const artifact = join(root, "save", "Mods", name + ".tmod");
    mkdirSync(dirname(artifact), { recursive: true });
    writeFileSync(artifact, tmodBytes(name));
    for (const key of textureKeys) keys?.add(key);
    return { artifact, version: "1.0.0", log: join(root, "out.log") };
  },
  async diagnose(root) {
    diagnosed = root;
    return { warnings: [], errors: diagnosticErrors, itemBindings: [], requiredTextures };
  },
};

const lib = new URL("../.pi/lib/", import.meta.url).href;
const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      context.parentURL?.startsWith(lib) &&
      ["./tml-build.ts", "./tml-diagnostics.ts"].includes(specifier)
    ) {
      return {
        shortCircuit: true,
        url: "data:text/javascript," + encodeURIComponent(`
          export const { buildTml, diagnose, isExcludedInput, readTmod, readTmodName } =
            globalThis[Symbol.for("test-preset-validation.dependencies")];
        `),
      };
    }
    return nextResolve(specifier, context);
  },
});
const { default: register } = await import("../.pi/extensions/mod-lint.ts");
const { verified } = await import("../.pi/lib/mod-artifacts.ts");
hook.deregister();

function setup(t, installPaths = {}) {
  const cwd = realpathSync.native(mkdtempSync(join(tmpdir(), "validate-presets-")));
  t.after(() => {
    onBuild = undefined;
    diagnosed = undefined;
    diagnosticErrors = [];
    requiredTextures.length = 0;
    textureKeys.clear();
    rmSync(cwd, { recursive: true, force: true });
  });
  const modDir = "your_mods/Coast";
  const mod = join(cwd, modDir);
  mkdirSync(mod, { recursive: true });
  const tmlAssembly = join(cwd, "tModLoader.dll");
  writeFileSync(tmlAssembly, "fixture loader");
  writeFileSync(
    join(cwd, ".gamer-agent.local.json"),
    JSON.stringify({ tmlDir: cwd, tmlAssembly, ...installPaths }),
  );
  let tool;
  register({ registerTool(value) { tool = value; } });
  return {
    mod,
    source() {
      const src = join(mod, "src", "CoastMod");
      mkdirSync(src, { recursive: true });
      writeFileSync(join(src, "build.txt"), "version = 1.0\n");
      return src;
    },
    async validate(signal = t.signal) {
      const result = await tool.execute("test", { modDir }, signal, undefined, boundSession(cwd, modDir));
      assert.equal(result.details.text, result.content[0].text);
      return result.details;
    },
    installArtifact: () => verified(mod, { forInstall: true }),
  };
}

function pair(mod, kind, id) {
  const dir = join(mod, kind + "s", id);
  const extensions = kind === "player" ? ["plr", "tplr"] : ["wld", "twld"];
  mkdirSync(join(dir, "working"), { recursive: true });
  const working = Object.fromEntries(extensions.map((ext) => {
    const path = `working/${kind}.${ext}`;
    writeFileSync(join(dir, path), `${id} ${ext}`);
    return [ext, path];
  }));
  writeFileSync(join(dir, `project.${kind}.json`), JSON.stringify({ working }));
  return dir;
}

const stale = { message: "Player or world presets have changed since the last build." };

function setupInstallPaths(t) {
  const dir = mkdtempSync(join(tmpdir(), "validate-names-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const tmlRoot = join(dir, "Mods");
  const tmlWorkshopDir = join(dir, "workshop");
  return { tmlRoot, tmlWorkshopDir, ...setup(t, { tmlRoot, tmlWorkshopDir, tmlBranch: "stable" }) };
}

test("validation suggests an available internal name without installing or rejecting the build", async t => {
  const { mod, source, validate, installArtifact, tmlRoot, tmlWorkshopDir } = setupInstallPaths(t);
  source();
  const receipt = join(mod, ".pi-mod.json");
  const installed = join(tmlRoot, "OtherFile.tmod");
  const subscribed = join(tmlWorkshopDir, "123", "2026.10", "Library.tmod");
  mkdirSync(tmlRoot);
  mkdirSync(dirname(subscribed), { recursive: true });
  writeFileSync(join(tmlRoot, "CoastMod.tmod"), tmodBytes("Other"));
  assert.deepEqual((await validate()).warnings, []);

  writeFileSync(installed, tmodBytes("CoastMod"));
  writeFileSync(subscribed, tmodBytes("CoastMod_pimod"));
  const result = await validate();
  assert.ok(result.ok);
  assert.match(result.text, /^PASS: .*\nWARN: Internal name CoastMod is already in use\.\nSuggested internal name: CoastMod_pimod1$/);
  assert.equal(result.warnings.length, 1);
  assert.equal((await installArtifact()).name, "CoastMod");
  assert.equal(existsSync(receipt), false);
  assert.deepEqual(readFileSync(installed), tmodBytes("CoastMod"));

  writeFileSync(receipt, JSON.stringify({
    kind: "tml", project: "Coast", name: "CoastMod", installedDir: "CoastMod_pimod1.tmod",
  }));
  assert.deepEqual((await validate()).warnings, []);
});

test("validation checks the preset-only internal name against Workshop before local installation", async t => {
  const { mod, validate, tmlRoot, tmlWorkshopDir } = setupInstallPaths(t);
  pair(mod, "world", "island");
  mkdirSync(join(tmlWorkshopDir, "456"), { recursive: true });
  writeFileSync(join(tmlWorkshopDir, "456", "Other.tmod"), tmodBytes("Presets_Coast"));
  const result = await validate();
  assert.ok(result.ok);
  assert.match(result.text, /WARN: Internal name Presets_Coast is already in use\.\nSuggested internal name: Presets_Coast_pimod/);
  assert.equal(existsSync(tmlRoot), false);
  writeFileSync(join(mod, "preset-name.txt"), "Presets_Coast_pimod");
  assert.deepEqual((await validate()).warnings, []);
});

test("validate_mod builds a preset-only player project and reports its IDs", async (t) => {
  const { mod, validate, installArtifact } = setup(t);
  pair(mod, "player", "scout");
  onBuild = ({ name, stage }) => {
    assert.equal(name, "Presets_Coast");
    assert.equal(readFileSync(join(stage, "Presets", "Players", "scout.plr"), "utf8"), "scout plr");
  };
  const result = await validate();
  assert.ok(result.ok, result.text);
  assert.equal(diagnosed, undefined);
  assert.deepEqual(result.players, ["scout"]);
  assert.deepEqual(result.worlds, []);
  assert.match(result.text, /^Packaged players: 1$/m);
  assert.match(result.text, /^Packaged worlds: 0$/m);
  assert.deepEqual((await installArtifact()).players, ["scout"]);
});

test("validate_mod builds only selected worlds and honors a preset-only internal name", async (t) => {
  const { mod, validate, installArtifact } = setup(t);
  pair(mod, "world", "valley");
  const preview = join(mod, ".preview", "world-candidates", "preview");
  mkdirSync(preview, { recursive: true });
  writeFileSync(join(preview, "world.wld"), "candidate");
  const nameFile = join(mod, "preset-name.txt");
  writeFileSync(nameFile, "Presets_Coast_pimod\n");
  const result = await validate();
  assert.ok(result.ok, result.text);
  assert.deepEqual(result.players, []);
  assert.deepEqual(result.worlds, ["valley"]);
  assert.match(result.text, /^Packaged worlds: 1$/m);
  assert.equal((await installArtifact()).name, "Presets_Coast_pimod");
  writeFileSync(nameFile, "Presets_Coast_pimod2");
  await assert.rejects(installArtifact(), /changed input/i);
  writeFileSync(nameFile, "../invalid");
  assert.match((await validate()).text, /^FAIL: .*preset-name\.txt/m);
});

test("mixed validation checks source and packages players and worlds with the source identity", async (t) => {
  const { mod, source, validate, installArtifact } = setup(t);
  const src = source();
  writeFileSync(join(dirname(src), ".DS_Store"), "unrelated file");
  pair(mod, "player", "scout");
  pair(mod, "world", "valley");
  writeFileSync(join(mod, "preset-name.txt"), "IgnoredWithSource");
  const result = await validate();
  assert.ok(result.ok, result.text);
  assert.equal(diagnosed, src);
  assert.deepEqual(result.players, ["scout"]);
  assert.deepEqual(result.worlds, ["valley"]);
  assert.equal((await installArtifact()).name, "CoastMod");
  const receipt = join(mod, "obj", "validation", "current.json");
  const record = JSON.parse(readFileSync(receipt, "utf8"));
  writeFileSync(receipt, JSON.stringify({ ...record, players: null, worlds: [] }));
  const checked = await installArtifact();
  assert.deepEqual(checked.players, ["scout"]);
  assert.deepEqual(checked.worlds, ["valley"]);
  diagnosticErrors = ["fixture diagnostic error"];
  assert.match((await validate()).text, /^FAIL: .*fixture diagnostic error/m);
  await assert.rejects(installArtifact(), /changed input/i);
});

test("preset edits and removals block installation but allow continued development", async (t) => {
  const { mod, validate, installArtifact } = setup(t);
  const player = pair(mod, "player", "scout");
  const result = await validate();
  assert.ok(result.ok, result.text);
  const artifact = (await installArtifact()).artifact;
  writeFileSync(join(player, "working", "player.plr"), "edited");
  assert.equal((await verified(mod)).artifact, artifact);
  await assert.rejects(installArtifact(), stale);
  rmSync(join(player, "working", "player.tplr"));
  assert.equal((await verified(mod)).artifact, artifact);
  await assert.rejects(installArtifact(), stale);
  rmSync(player, { recursive: true });
  assert.equal((await verified(mod)).artifact, artifact);
  await assert.rejects(installArtifact(), stale);
});

test("validate_mod warns only for fully transparent PNGs and keeps the build installable", async (t) => {
  const { mod, source, validate, installArtifact } = setup(t);
  const path = join(source(), "Mount.png");
  const rgba = Buffer.from([255, 0, 0, 0, 0, 0, 0, 0]);
  const png = () => encodePng({ width: 1, height: 2, rgba });
  mkdirSync(join(mod, ".preview"));
  writeFileSync(join(mod, ".preview", "draft.png"), png());
  writeFileSync(path, png());
  const result = await validate();
  assert.ok(result.ok, result.text);
  assert.equal(result.warnings.length, 1);
  assert.match(result.text, /\nWARN: Mount\.png: All pixels are transparent/);
  assert.equal((await installArtifact()).name, "CoastMod");

  rgba[7] = 1;
  writeFileSync(path, png());
  const fixed = await validate();
  assert.ok(fixed.ok, fixed.text);
  assert.deepEqual(fixed.warnings, []);

  writeFileSync(path, "broken");
  assert.equal((await validate()).ok, false);
});

test("code-only validation keeps its shape and detects later additions before installation", async (t) => {
  const { mod, source, validate, installArtifact } = setup(t);
  const src = source();
  const old = await validate();
  assert.ok(old.ok, old.text);
  assert.equal(old.players, undefined);
  assert.equal(old.worlds, undefined);
  assert.doesNotMatch(old.text, /Packaged/);
  const artifact = (await installArtifact()).artifact;
  pair(mod, "world", "valley");
  assert.equal((await verified(mod)).artifact, artifact);
  await assert.rejects(installArtifact(), stale);
  const mixed = await validate();
  assert.ok(mixed.ok, mixed.text);
  assert.deepEqual((await installArtifact()).worlds, ["valley"]);
  writeFileSync(join(src, "build.txt"), "version = 2.0\n");
  await assert.rejects(verified(mod), /changed input/i);
});

test("validate_mod rejects an empty project and a preset added during a code build", async (t) => {
  const { source, mod, validate, installArtifact } = setup(t);
  const empty = await validate();
  assert.equal(empty.ok, false, empty.text);
  source();
  onBuild = () => pair(mod, "player", "scout");
  const changed = await validate();
  assert.equal(changed.ok, false, changed.text);
  assert.match(changed.text, /presets.*changed/i);
  await assert.rejects(installArtifact());
});

test("validate_mod invalidates a previous build when the next package loses a required texture", async (t) => {
  const { source, validate, installArtifact } = setup(t);
  source();
  requiredTextures.push({ at: "Boar.cs:3", kind: "NPC", key: "CoastMod/NPCs/Boar" });
  textureKeys.add("NPCs/Boar");
  assert.equal((await validate()).ok, true);
  textureKeys.clear();
  const missing = await validate();
  assert.equal(missing.ok, false);
  assert.match(missing.text, /^FAIL: Boar.cs:3 Missing NPC texture: CoastMod\/NPCs\/Boar\nNEXT:/);
  await assert.rejects(installArtifact(), /changed input/i);
  textureKeys.add("NPCs/boar");
  const repaired = await validate();
  assert.equal(repaired.ok, true);
  assert.match(repaired.text, /WARN: .*texture case mismatch/);
  assert.equal((await installArtifact()).name, "CoastMod");
});

test("tML defaults apply without build.txt and unrelated pack files stay outside the build", async t => {
  const { mod, source, validate, installArtifact } = setup(t);
  const src = source();
  rmSync(join(src, "build.txt"));
  writeFileSync(join(src, "Code.cs"), "class Helper {}");
  assert.ok((await validate()).ok);
  mkdirSync(join(mod, "pack"));
  writeFileSync(join(mod, "pack", "Broken.png"), "broken");
  onBuild = ({stage}) => assert.ok(!existsSync(join(stage, "pack")));
  assert.ok((await validate()).ok);
  assert.ok(existsSync((await installArtifact()).artifact));
});

test("only active PNGs are checked and unsupported transparency is reported once", async t => {
  const { source, validate } = setup(t);
  const src = source();
  mkdirSync(join(src, "Drafts"));
  writeFileSync(join(src, "Drafts", "Bad.png"), "truncated");
  writeFileSync(join(src, "build.txt"), "buildIgnore = other.cs\nbuildIgnore = DRAFTS\\*.p?g, other.cs");
  assert.ok((await validate()).ok);
  const gray = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAQAAADYv8WvAAAAEElEQVR4nGOo+P/hPwOIAAAggAbN5hO7FgAAAABJRU5ErkJggg==", "base64");
  for (const file of ["A.png", "B.png"]) writeFileSync(join(src, file), gray);
  const result = await validate();
  assert.ok(result.ok, result.text);
  assert.match(result.text, /NOTE: Skipped the transparency check for A.png, B.png\./);
  assert.deepEqual(result.warnings, []);
  writeFileSync(join(src, "build.txt"), "buildIgnore = other.cs");
  assert.match((await validate()).text, /FAIL: .*Bad.png/);
});

test("validation removes only its own scratch files after success, failure and cancellation", async t => {
  const { mod, source, validate, installArtifact } = setup(t);
  source();
  const previous = join(mod, "obj/validation/previous/loader");
  mkdirSync(previous, {recursive:true});
  for (const outcome of ["success", "failure", "cancel"]) {
    let dir;
    const controller = new AbortController();
    onBuild = ({stage}) => {
      dir = dirname(dirname(stage));
      mkdirSync(join(dir, "loader"));
      writeFileSync(join(dir, "out.log"), outcome);
      if (outcome === "failure") throw Error("fixture build failed");
      if (outcome === "cancel") controller.abort();
    };
    if (outcome === "cancel") await assert.rejects(validate(controller.signal), /abort/i);
    else assert.equal((await validate()).ok, outcome === "success");
    assert.equal(existsSync(join(dir, "loader")), false);
    assert.equal(existsSync(join(dir, "src")), false);
    assert.equal(readFileSync(join(dir, "out.log"), "utf8"), outcome);
    assert.ok(existsSync(previous));
    if (outcome === "success") assert.ok(existsSync((await installArtifact()).artifact));
    else assert.ok(!existsSync(join(dir, "save")));
  }
});

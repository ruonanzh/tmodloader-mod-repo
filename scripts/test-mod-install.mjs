import { boundSession } from "./fixtures/bound-session.mjs";
import { test } from "node:test";
import { syncBuiltinESMExports } from "node:module";
import assert from "node:assert/strict";
import { join } from "node:path";
import { tmpdir } from "node:os";
import fs, {
  symlinkSync,
  readdirSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
  readFileSync,
  existsSync,
} from "node:fs";
import { tmodBytes } from "./fixtures/tmod.mjs";
import { createHash, randomUUID } from "node:crypto";
import {
  verified,
  toolFailure,
  sha,
  treeHash,
} from "../.pi/lib/mod-artifacts.ts";
import registerInstall from "../.pi/extensions/mod-install.ts";
import registerLint from "../.pi/extensions/mod-lint.ts";
import { install } from "../.pi/lib/mod-installation.ts";
test("missing tools are infrastructure failures, not source errors", () => {
  for (const code of [
    "TOOLCHAIN_UNAVAILABLE",
    "INVALID_HELPER",
    "MISSING_DEPENDENCY",
  ])
    assert.throws(() => toolFailure(Error(code + ": missing")), /TOOL_FAILURE/);
});
test("system faults retain the underlying error code", () => {
  for (const code of ["ETIMEDOUT", "EACCES"])
    assert.throws(
      () =>
        toolFailure(
          new Error("wrapped", {
            cause: Object.assign(Error("fault"), { code }),
          }),
        ),
      /TOOL_FAILURE/,
    );
});
function setup(t) {
  const cwd = fs.realpathSync.native(
    mkdtempSync(join(tmpdir(), "tML – test ")),
  );
  t.after(() => rmSync(cwd, { recursive: true, force: true }));

  const mod = join(cwd, "your_mods", "coast"),
    save = join(cwd, "save"),
    src = join(mod, "src", "Coast"),
    tmlRoot = join(save, "tModLoader", "Mods"),
    target = join(tmlRoot, "Coast.tmod"),
    tmlAssembly = join(cwd, "tModLoader.dll");
  const state = join(cwd, ".gamer-agent.local.json");
  const paths = { tmlDir: cwd, tmlRoot, tmlAssembly, tmlBranch: "stable" };
  writeFileSync(state, JSON.stringify(paths));
  mkdirSync(src, { recursive: true });
  writeFileSync(tmlAssembly, "loader");
  writeFileSync(join(src, "build.txt"), "version = 1.0");

  function build(version = "1", name = "Coast", presets) {
    const id = randomUUID();
    const validation = join(mod, "obj", "validation");
    const output = join(validation, id, "save", "Mods");
    const artifact = join(output, name + ".tmod");

    mkdirSync(output, { recursive: true });
    const bytes = tmodBytes(name, version);
    writeFileSync(artifact, bytes);
    writeFileSync(
      join(validation, "current.json"),
      JSON.stringify({
        ok: true,
        id,
        kind: "tml",
        name,
        mod,
        artifact,
        tmlDir: cwd,
        loaderHash: sha(tmlAssembly),
        artifactHash: sha(artifact),
        inputHash: existsSync(join(mod, "src", name))
          ? treeHash(join(mod, "src", name))
          : undefined,
        ...presets,
      }),
    );

    return artifact;
  }
  const file = build();
  return { cwd, mod, save, src, tmlRoot, target, state, paths, file, build };
}
for (const fault of [
  "source",
  "artifact",
  "loader",
  "build",
  "branch",
  "missing branch",
  "unknown branch",
  "pack",
  "validation",
]) {
  test("reject stale or incompatible " + fault, async (t) => {
    const s = registered(t);
    await verified(s.mod);
    assertPass(await s.install());
    const record = join(s.mod, ".pi-mod.json"),
      prior = readFileSync(record),
      bytes = readFileSync(s.target);
    if (fault === "source") writeFileSync(join(s.src, "build.txt"), "changed");
    if (fault === "artifact") writeFileSync(s.file, "changed");
    if (fault === "loader") writeFileSync(s.paths.tmlAssembly, "changed");
    if (fault === "build")
      writeFileSync(
        s.state,
        JSON.stringify({ ...s.paths, tmlBuild: "changed" }),
      );
    if (fault.endsWith("branch"))
      writeFileSync(
        s.state,
        JSON.stringify({
          ...s.paths,
          tmlBranch:
            fault === "branch"
              ? "preview"
              : fault === "unknown branch"
                ? "unknown"
                : undefined,
        }),
      );
    if (fault === "pack") {
      mkdirSync(join(s.mod, "pack"));
      writeFileSync(join(s.mod, "pack", "pack.json"), "{}");
      rmSync(join(s.mod, "src"), { recursive: true });
      assertFail(await s.validate());
    }
    if (fault === "validation") {
      const r = join(s.mod, "obj", "validation", "current.json");
      writeFileSync(
        r,
        JSON.stringify({ ...JSON.parse(readFileSync(r)), kind: "pack" }),
      );
    }
    if (!fault.endsWith("branch")) await assert.rejects(verified(s.mod));
    assertFail(await s.install());
    assert.deepEqual(readFileSync(record), prior);
    assert.deepEqual(readFileSync(s.target), bytes);
  });
}

test("an unrelated pack does not invalidate a verified installation", async t => {
  const s = registered(t);
  mkdirSync(join(s.mod, "pack"));
  writeFileSync(join(s.mod, "pack", "pack.json"), "{}");
  assertPass(await s.install());
  assert.deepEqual(readFileSync(s.target), readFileSync(s.file));
});

test("registered update rolls back a receipt failure and can be retried", async (t) => {
  const s = registered(t);
  assertPass(await s.install());
  const record = join(s.mod, ".pi-mod.json"),
    prior = readFileSync(record);
  const second = s.build("2");
  await assert.rejects(
    install(s.mod, {
      save: s.save,
      beforeReceipt() {
        throw Error("injected");
      },
    }),
    /injected/,
  );
  assert.deepEqual(readFileSync(record), prior);
  assert.deepEqual(readFileSync(s.target), readFileSync(s.file));
  assertPass(await s.install());
  assert.deepEqual(readFileSync(s.target), readFileSync(second));
  assert.deepEqual(readdirSync(s.tmlRoot), ["Coast.tmod"]);
});

test("rollback preserves another mod that takes the installation path", async (t) => {
  const s = registered(t);
  assertPass(await s.install());
  s.build("2");
  const external = tmodBytes("Other");
  const result = await install(s.mod, {
    save: s.save,
    beforeReceipt() {
      writeFileSync(s.target, external);
    },
  });
  assert.equal(result.ok, false);
  assert.deepEqual(readFileSync(s.target), external);
});

test("a different internal name in the recorded file is never overwritten", async (t) => {
  const s = registered(t);
  assertPass(await s.install());
  const foreign = tmodBytes("Different");
  writeFileSync(s.target, foreign);
  const update = s.build("2");
  const result = await s.install();
  assertPass(result);
  const path = join(s.tmlRoot, "Coast_pimod.tmod");
  assert.equal(result.details.installedPath, path);
  assert.equal(result.details.name, "Coast");
  assert.deepEqual(readFileSync(s.target), foreign);
  assert.deepEqual(readFileSync(path), readFileSync(update));
});
test("an installation record cannot authorize a write outside Mods", async (t) => {
  const s = registered(t);
  assertPass(await s.install());
  const receipt = join(s.mod, ".pi-mod.json");
  const outside = join(s.save, "tModLoader", "Coast.tmod");
  const other = tmodBytes("Coast", "foreign");
  writeFileSync(outside, other);
  const old = readFileSync(s.target);
  const prior = JSON.parse(readFileSync(receipt));
  s.build("2");
  for (const bad of [
    { installedDir: "../Coast.tmod" },
    { project: "unrelated" },
    { kind: "pack" },
  ]) {
    writeFileSync(receipt, JSON.stringify({ ...prior, ...bad }));
    assertFail(await s.install());
    assert.deepEqual(readFileSync(outside), other);
    assert.deepEqual(readFileSync(s.target), old);
  }
});

// Registered tool assertions from AOTA 4d2fb22.
function assertPass({ content, details }) {
  assert.equal(details.ok, true, content);
  assert.match(content, /^PASS:/m);
  assert.doesNotMatch(content, /^NEXT:/m);
}

function assertFail({ content, details }) {
  assert.equal(details.ok, false, content);
  assert.match(content, /^FAIL:/m);
  assert.match(content, /^NEXT:/m);
}

function registered(t) {
  const s = setup(t);
  const previous = process.env.TERRARIA_TEST_SAVE;
  process.env.TERRARIA_TEST_SAVE = s.save;
  t.after(() => {
    if (previous === undefined) delete process.env.TERRARIA_TEST_SAVE;
    else process.env.TERRARIA_TEST_SAVE = previous;
  });
  const tools = new Map();
  const pi = {
    registerTool(tool) {
      tools.set(tool.name, tool);
    },
  };
  registerInstall(pi);
  registerLint(pi);
  const invoke = async (tool, modDir = "your_mods/coast", action) => {
    const params = action === undefined ? { modDir } : { modDir, action };
    const out = await tools
      .get(tool)
      .execute("test", params, undefined, undefined, boundSession(s.cwd, "your_mods/coast"));
    return { content: out.content[0].text, details: out.details };
  };
  return {
    ...s,
    validate: (modDir) => invoke("validate_mod", modDir),
    tool: tools.get("install_mod"),
    install: (modDir, action) => invoke("install_mod", modDir, action),
  };
}

test("a conflicting panel path cannot redirect an installation", async (t) => {
  const s = registered(t);
  assertPass(await s.install());
  const original = readFileSync(s.target);
  const modInstallDir = join(s.save, "ResourcePacks");
  writeFileSync(s.state, JSON.stringify({ ...s.paths, modInstallDir }));
  assertFail(await s.install());
  assert.deepEqual(readFileSync(s.target), original);
  assert(!existsSync(modInstallDir));
});

test("installation has no action parameter and rejects obsolete removal requests", async (t) => {
  const s = registered(t);
  const schema = s.tool.parameters;
  assert.ok(!("action" in (schema.properties ?? schema)));
  await assert.rejects(s.install(undefined, "uninstall"), /INVALID_ACTION/);
  await assert.rejects(s.install(undefined, "remove"), /INVALID_ACTION/);
  assert.ok(!existsSync(s.target));
});

for (const suffix of ["_pimod", "_pimod1"]) {
  test(
    "a filename collision keeps the ID and updates " + suffix + " in place",
    async (t) => {
      const s = registered(t);
      mkdirSync(s.tmlRoot, { recursive: true });
      const occupied = [s.target];
      if (suffix === "_pimod1")
        occupied.push(join(s.tmlRoot, "Coast_pimod.tmod"));
      for (const [i, path] of occupied.entries())
        writeFileSync(path, tmodBytes("Other" + i));
      const enabled = join(s.tmlRoot, "enabled.json");
      writeFileSync(enabled, '["Coast"]');
      const before = treeHash(s.src);
      const result = await s.install();
      assertPass(result);
      const name = "Coast" + suffix + ".tmod",
        installed = join(s.tmlRoot, name);
      assert.equal(result.details.installedPath, installed);
      assert.equal(result.details.enabled, true);
      assert.equal(result.details.name, "Coast");
      assert.match(result.content, /NOTE: .*filename/i);
      assert.equal(
        JSON.parse(readFileSync(join(s.mod, ".pi-mod.json"))).installedDir,
        name,
      );
      assert.equal(treeHash(s.src), before);
      assert.deepEqual(readFileSync(installed), readFileSync(s.file));
      for (const [i, path] of occupied.entries()) {
        assert.deepEqual(readFileSync(path), tmodBytes("Other" + i));
        rmSync(path);
      }
      const update = s.build("2");
      assert.equal((await s.install()).details.installedPath, installed);
      assert.deepEqual(readFileSync(installed), readFileSync(update));
      assert(!existsSync(s.target));
      rmSync(installed);
      assert.equal((await s.install()).details.installedPath, installed);
      assert.deepEqual(readFileSync(installed), readFileSync(update));
      assert.equal(readFileSync(enabled, "utf8"), '["Coast"]');
    },
  );
}

test("an updated or missing recorded copy can be installed again", async (t) => {
  const s = registered(t);
  assertPass(await s.install());
  writeFileSync(s.target, tmodBytes("Coast", "external"));
  const update = s.build("2");
  assertPass(await s.install());
  assert.deepEqual(readFileSync(s.target), readFileSync(update));
  rmSync(s.target);
  assertPass(await s.install());
  assert.deepEqual(readFileSync(s.target), readFileSync(update));
});

test("an unrelated damaged local package does not block installation", async (t) => {
  const s = registered(t);
  mkdirSync(s.tmlRoot, { recursive: true });
  const file = join(s.tmlRoot, "Damaged.tmod");
  writeFileSync(file, "damaged");
  assertPass(await s.install());
  assert.equal(readFileSync(file, "utf8"), "damaged");
});

test("an unrecorded game returns NO_TARGET and creates no installation", async (t) => {
  const s = registered(t);
  await verified(s.mod);
  rmSync(join(s.cwd, ".gamer-agent.local.json"));
  const result = await s.install();
  assertFail(result);
  assert.equal(result.details.reason, "NO_TARGET");
  assert.match(result.content, /NEXT: .*try_set_game_dir/);
  assert.ok(!existsSync(s.target));
});

test("reject symlinked artifacts and destinations without writing through them", async (t) => {
  const s = registered(t);
  const outside = join(s.cwd, "outside");
  mkdirSync(outside);
  const link = join(s.cwd, "your_mods", "escape");
  symlinkSync(outside, link, "junction");
  for (const tool of [s.install, s.validate]) {
    for (const path of ["your_mods/missing", outside, "", link, null, 1])
      await assert.rejects(tool(path), /PROJECT|LINK/);
  }
  await verified(s.mod);
  mkdirSync(join(s.save, "tModLoader"), { recursive: true });
  symlinkSync(outside, s.tmlRoot, "junction");
  assertFail(await s.install());
  symlinkSync(outside, join(s.src, "escape"), "junction");
  assertFail(await s.validate());
  assert.deepEqual(readdirSync(outside), []);
});

test("workspace aliases share the installation lock", async (t) => {
  const s = registered(t);
  await verified(s.mod);
  assertPass(await s.install());
  const alias = mkdtempSync(join(tmpdir(), "workspace-alias-"));
  t.after(() => rmSync(alias, { recursive: true, force: true }));
  symlinkSync(s.cwd, join(alias, "workspace"), "junction");
  const updating = s.install();
  const result = await install(join(alias, "workspace", "your_mods", "coast"), {
    save: s.save,
  }).catch((e) => String(e));
  const updated = await updating;
  assert.match(String(result), /in progress/);
  assertPass(updated);
  assert.equal(updated.details.installedPath, s.target);
});

test(
  "Windows updates find the actual file with a differently cased project path",
  { skip: process.platform !== "win32" },
  async (t) => {
    const s = setup(t),
      alias = join(s.cwd, "your_mods", "COAST");
    mkdirSync(s.tmlRoot, { recursive: true });
    const foreign = tmodBytes("Different");
    writeFileSync(s.target, foreign);
    const first = await install(s.mod, { save: s.save });
    const update = s.build("2");
    const result = await install(alias, { save: s.save });
    assert.equal(result.installedPath, first.installedPath);
    assert.deepEqual(readFileSync(result.installedPath), readFileSync(update));
    assert.deepEqual(readFileSync(s.target), foreign);
  },
);

test(
  "a legacy Windows receipt accepts the same project but not a junction",
  { skip: process.platform !== "win32" },
  async (t) => {
    const s = setup(t),
      receipt = join(s.mod, ".pi-mod.json");
    await install(s.mod, { save: s.save });
    const old = { ...JSON.parse(readFileSync(receipt)), project: "COAST" };
    writeFileSync(receipt, JSON.stringify(old));
    const update = s.build("2");
    assert.equal(
      (await install(s.mod, { save: s.save })).installedPath,
      s.target,
    );
    assert.deepEqual(readFileSync(s.target), readFileSync(update));
    symlinkSync(s.mod, join(s.cwd, "your_mods", "other"), "junction");
    writeFileSync(receipt, JSON.stringify({ ...old, project: "other" }));
    s.build("3");
    await assert.rejects(install(s.mod, { save: s.save }));
    assert.deepEqual(readFileSync(s.target), readFileSync(update));
  },
);

test("registered install explains a duplicate internal name under a different filename", async (t) => {
  const s = registered(t);

  const { mod, tmlRoot } = s;
  mkdirSync(tmlRoot, { recursive: true });
  const bytes = readFileSync(s.file);
  const other = join(tmlRoot, "Sunset.tmod");
  writeFileSync(other, bytes);
  const result = await s.install("your_mods/coast");
  assertNameConflict(result, "Coast_pimod");
  assert.deepEqual(readFileSync(other), bytes);
  assert.deepEqual(readdirSync(tmlRoot), ["Sunset.tmod"]);
  assert.ok(!existsSync(join(mod, ".pi-mod.json")));
});

function assertNameConflict(result, suggestedName) {
  assertFail(result);
  assert.equal(result.details.reason, "NAME_CONFLICT");
  assert.equal(result.details.name, "Coast");
  assert.equal(result.details.suggestedName, suggestedName);
  assert.ok(result.content.includes(suggestedName));
}

test("an internal name collision requires a rebuild before retrying with the new ID", async (t) => {
  const s = registered(t);
  mkdirSync(s.tmlRoot, { recursive: true });
  writeFileSync(s.target, tmodBytes("Coast"));
  writeFileSync(join(s.tmlRoot, "Ocean.tmod"), tmodBytes("Coast_pimod"));
  const before = treeHash(s.tmlRoot);
  const result = await s.install();
  const name = "Coast_pimod1";
  assertNameConflict(result, name);
  assert.equal(treeHash(s.tmlRoot), before);
  assert(!existsSync(join(s.mod, ".pi-mod.json")));
  fs.renameSync(s.src, join(s.mod, "src", name));
  assertFail(await s.install());
  const artifact = s.build("2", name);
  assertInstalled(await s.install(), s.tmlRoot, name, false);
  assert.deepEqual(
    readFileSync(join(s.tmlRoot, name + ".tmod")),
    readFileSync(artifact),
  );
  assert.deepEqual(readFileSync(s.target), tmodBytes("Coast"));
});

test("first install checks internal names in the discovered Workshop directory", async (t) => {
  const s = registered(t);
  const tmlWorkshopDir = join(s.cwd, "workshop", "content", "1281930");
  const dir = join(tmlWorkshopDir, "123456", "2025.10");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "Sunset.tmod"), tmodBytes("Coast"));
  const nested = join(dir, "extra", "mods");
  mkdirSync(nested, { recursive: true });
  writeFileSync(join(nested, "Beach.tmod"), tmodBytes("Coast_pimod"));
  writeFileSync(s.state, JSON.stringify({ ...s.paths, tmlWorkshopDir }));
  const before = treeHash(tmlWorkshopDir);
  const result = await s.install();
  assertNameConflict(result, "Coast_pimod1");
  assert.equal(treeHash(tmlWorkshopDir), before);
  assert.ok(!existsSync(s.target));
  assert.ok(!existsSync(join(s.mod, ".pi-mod.json")));
});

test("Workshop links are skipped and a later collision warns without changing the installed ID", async (t) => {
  const s = registered(t);
  const tmlWorkshopDir = join(s.cwd, "workshop");
  const outside = join(s.cwd, "outside");
  mkdirSync(tmlWorkshopDir);
  mkdirSync(outside);
  writeFileSync(join(outside, "Another.tmod"), tmodBytes("Coast"));
  symlinkSync(outside, join(tmlWorkshopDir, "12345"), "junction");
  writeFileSync(s.state, JSON.stringify({ ...s.paths, tmlWorkshopDir }));
  assertPass(await s.install());
  const update = s.build("2");
  const item = join(tmlWorkshopDir, "23456");
  mkdirSync(item);
  writeFileSync(join(item, "Other.tmod"), tmodBytes("Coast"));
  const result = await s.install();
  assertPass(result);
  assert.match(result.content, /^WARN: .*Workshop/im);
  assert.equal(result.details.name, "Coast");
  assert.equal(result.details.suggestedName, undefined);
  assert.deepEqual(readFileSync(s.target), readFileSync(update));
  assert.deepEqual(readFileSync(join(item, "Other.tmod")), tmodBytes("Coast"));
});

test("a later local ID conflict preserves both files without suggesting a new identity", async (t) => {
  const s = registered(t);
  assertPass(await s.install());
  writeFileSync(join(s.tmlRoot, "Other.tmod"), tmodBytes("Coast", "other"));
  const before = treeHash(s.tmlRoot);
  s.build("2");
  const result = await s.install();
  assertFail(result);
  assert.equal(result.details.suggestedName, undefined);
  assert.equal(treeHash(s.tmlRoot), before);
});

function assertInstalled(
  result,
  root,
  name,
  enabled,
  presets = [],
  displayName = name,
) {
  assertPass(result);
  const { content, details } = result;
  const installedPath = join(root, name + ".tmod");
  assert.equal(details.verified, true);
  assert.equal(details.displayName, displayName);
  assert.equal(details.name, name);
  assert.equal(details.installedPath, installedPath);
  assert.equal(details.enabled, enabled);
  const text = [
    "PASS: Installed " + name + ".",
    "Display name: " + displayName,
    "Internal name: " + name,
    "Installed path: " + installedPath,
    "Enabled: " + (enabled === null ? "unknown" : enabled ? "yes" : "no"),
    ...presets,
  ];
  for (const line of text)
    assert.ok(content.split("\n").includes(line), content);
}

function addPreset(projectDir, kind, id) {
  const player = kind === "player";
  const group = player ? "Players" : "Worlds";
  const directory = join(projectDir, group.toLowerCase(), id);
  const extensions = player ? ["plr", "tplr"] : ["wld", "twld"];
  mkdirSync(join(directory, "working"), { recursive: true });
  const working = Object.fromEntries(
    extensions.map((ext) => [ext, `working/${kind}.${ext}`]),
  );
  const entries = extensions.map((ext) => {
    const path = join(directory, working[ext]);
    writeFileSync(path, `${id} ${ext}`);
    return [`Presets/${group}/${id}.${ext}`, sha(path)];
  });
  writeFileSync(
    join(directory, `project.${kind}.json`),
    JSON.stringify({ working }),
  );
  return entries;
}

function presetBuild(s, entries, players, worlds, name = "Coast") {
  const presetsHash = createHash("sha256")
    .update(JSON.stringify([...entries].sort()))
    .digest("hex");
  return s.build("2", name, { presetsHash, players, worlds });
}

const stalePresetText =
  "FAIL: Player or world presets have changed since the last build.\nNEXT: Run validate_mod again.";

test("adding presets invalidates a legacy code-only build", async (t) => {
  const s = registered(t);
  assertPass(await s.install());
  const receipt = join(s.mod, ".pi-mod.json");
  const prior = [readFileSync(receipt), readFileSync(s.target)];
  addPreset(s.mod, "player", "scout");

  const result = await s.install();
  assertFail(result);
  assert.equal(result.details.reason, "STALE_PRESETS");
  assert.equal(result.content, stalePresetText);
  assert.deepEqual([readFileSync(receipt), readFileSync(s.target)], prior);
});

test("install reports bundled presets and leaves saves and enabled status intact", async (t) => {
  const s = registered(t);
  const entries = [
    ...addPreset(s.mod, "player", "scout"),
    ...addPreset(s.mod, "player", "mage"),
    ...addPreset(s.mod, "world", "inland"),
  ];
  const artifact = presetBuild(s, entries, ["mage", "scout"], ["inland"]);
  const root = join(s.save, "tModLoader");
  const players = join(root, "Players"),
    worlds = join(root, "Worlds");
  mkdirSync(players, { recursive: true });
  mkdirSync(worlds);
  writeFileSync(join(players, "Coast_scout.plr"), "original player");
  writeFileSync(join(worlds, "Coast_inland.wld"), "original world");
  const hash = [treeHash(players), treeHash(worlds)];
  mkdirSync(s.tmlRoot);
  const enabled = join(s.tmlRoot, "enabled.json");
  writeFileSync(enabled, '["Coast","Unrelated"]');

  assertInstalled(await s.install(), s.tmlRoot, "Coast", true, [
    "Bundled players: 2",
    "Bundled worlds: 1",
    "These presets are imported when the mod loads. Existing saves are preserved.",
  ]);
  assert.deepEqual(readFileSync(s.target), readFileSync(artifact));
  assert.deepEqual([treeHash(players), treeHash(worlds)], hash);
  assert.equal(readFileSync(enabled, "utf8"), '["Coast","Unrelated"]');

  const receipt = join(s.mod, ".pi-mod.json");
  const prior = [readFileSync(receipt), readFileSync(s.target)];
  writeFileSync(
    join(s.mod, "worlds", "inland", "working", "world.wld"),
    "edit",
  );
  const result = await s.install();
  assertFail(result);
  assert.equal(result.details.reason, "STALE_PRESETS");
  assert.equal(result.content, stalePresetText);
  assert.deepEqual([readFileSync(receipt), readFileSync(s.target)], prior);
  assert.deepEqual([treeHash(players), treeHash(worlds)], hash);
  assert.equal(readFileSync(enabled, "utf8"), '["Coast","Unrelated"]');
});

for (const name of ["Presets_coast", "Presets_" + "a".repeat(119)]) {
  test(`a pure preset project can rebuild with a suggested name (${name.length} bytes)`, async (t) => {
    const s = registered(t);
    rmSync(join(s.mod, "src"), { recursive: true });
    const entries = addPreset(s.mod, "world", "inland");
    const nameFile = join(s.mod, "preset-name.txt");
    if (name !== "Presets_coast") writeFileSync(nameFile, name + "\n");
    presetBuild(s, entries, [], ["inland"], name);
    mkdirSync(s.tmlRoot, { recursive: true });
    const existing = join(s.tmlRoot, name + ".tmod");
    const existingBytes = tmodBytes(name);
    writeFileSync(existing, existingBytes);

    const conflict = await s.install();
    assertFail(conflict);
    assert.equal(conflict.details.reason, "NAME_CONFLICT");
    assert.equal(conflict.details.suggestedName, name + "_pimod");
    assert.ok(!existsSync(join(s.mod, ".pi-mod.json")));
    const suggested = conflict.details.suggestedName;
    writeFileSync(nameFile, suggested + "\n");
    assertFail(await s.install());
    assert.ok(!existsSync(join(s.tmlRoot, suggested + ".tmod")));
    const artifact = presetBuild(s, entries, [], ["inland"], suggested);

    assertInstalled(
      await s.install(),
      s.tmlRoot,
      suggested,
      false,
      [
        "Bundled players: 0",
        "Bundled worlds: 1",
        "These presets are imported when the mod loads. Existing saves are preserved.",
      ],
      "coast",
    );
    assert.deepEqual(readFileSync(existing), existingBytes);
    assert.deepEqual(
      readFileSync(join(s.tmlRoot, suggested + ".tmod")),
      readFileSync(artifact),
    );
    assert.ok(!existsSync(join(s.tmlRoot, "enabled.json")));
    assert.ok(!existsSync(join(s.save, "tModLoader", "Worlds")));
  });
}

test("installation reports the display name from the validated source", async (t) => {
  const s = registered(t);
  writeFileSync(
    join(s.src, "build.txt"),
    "version = 2.0\r\ndisplayName = Côte = Coast\r\n",
  );
  s.build("2");
  assertInstalled(
    await s.install(),
    s.tmlRoot,
    "Coast",
    false,
    [],
    "Côte = Coast",
  );
});

test("enabled.json is read without changes after installation and updates", async (t) => {
  const s = registered(t);
  const file = join(s.tmlRoot, "enabled.json");
  assertInstalled(await s.install(), s.tmlRoot, "Coast", false);
  assert.ok(!existsSync(file));
  s.build("2");
  for (const [input, expected] of [
    ['\uFEFF["Coast"]', true],
    ['["coast","Coast_pimod"]', false],
    ['["Coast",42]', null],
    ["{}", null],
    ["[", null],
  ]) {
    writeFileSync(file, input);
    assertInstalled(await s.install(), s.tmlRoot, "Coast", expected);
    assert.equal(readFileSync(file, "utf8"), input);
  }
  writeFileSync(file, '["Coast"]');
  const read = fs.readFileSync;
  const denied = t.mock.method(fs, "readFileSync", (path, ...args) => {
    if (path === file) throw Object.assign(Error("denied"), { code: "EACCES" });
    return read(path, ...args);
  });
  syncBuiltinESMExports();
  try {
    assertInstalled(await s.install(), s.tmlRoot, "Coast", null);
  } finally {
    denied.mock.restore();
    syncBuiltinESMExports();
  }
  rmSync(file);
  symlinkSync(s.src, file, "junction");
  assertInstalled(await s.install(), s.tmlRoot, "Coast", null);
});

test("a renamed installation checks the new internal name", async (t) => {
  const s = registered(t);
  assertPass(await s.install());
  writeFileSync(join(s.tmlRoot, "enabled.json"), '["Coast"]');
  const name = "Coast_pimod";
  fs.renameSync(s.src, join(s.mod, "src", name));
  const artifact = s.build("2", name);
  assertInstalled(await s.install(), s.tmlRoot, name, false);
  assert.ok(!existsSync(s.target));
  assert.deepEqual(
    readFileSync(join(s.tmlRoot, name + ".tmod")),
    readFileSync(artifact),
  );
});

test("validation and installation check the session before writing", async t => {
  const s = registered(t);
  mkdirSync(join(s.cwd, "your_mods/other"));
  for (const register of [registerLint, registerInstall]) {
    let tool;
    register({ registerTool(value) { tool = value; } });
    const invoke = ctx => tool.execute("test", { modDir: s.mod }, undefined, undefined, ctx);
    await assert.rejects(invoke(boundSession(s.cwd, "your_mods/other")), /WRONG_MOD/);
    await assert.rejects(invoke(boundSession(s.cwd)), /NO_BOUND_MOD/);
    await assert.rejects(invoke({cwd:s.cwd, sessionManager:{getEntries:()=>[
      {type:"custom", customType:"game-helper"}]}}), /HELPER_READ_ONLY/);
  }
  assert.equal(existsSync(s.target), false);
  assertPass(await s.install(s.mod));
});

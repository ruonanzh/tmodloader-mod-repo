import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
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
  for (const code of ["TOOLCHAIN_UNAVAILABLE", "INVALID_HELPER", "MISSING_DEPENDENCY"])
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
  "mixed",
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
    if (fault === "pack" || fault === "mixed") {
      mkdirSync(join(s.mod, "pack"));
      writeFileSync(join(s.mod, "pack", "pack.json"), "{}");
      if (fault === "pack") rmSync(join(s.mod, "src"), { recursive: true });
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
    if (fault.endsWith("branch") || fault === "mixed" || fault === "pack")
      assertFail(await s.uninstall());
    assert.deepEqual(readFileSync(record), prior);
    assert.deepEqual(readFileSync(s.target), bytes);
  });
}

test("registered update rolls back a receipt failure and can be retried", async (t) => {
  const s = registered(t);
  assertPass(await s.install());
  const record = join(s.mod, ".pi-mod.json"),
    prior = readFileSync(record);
  const second = s.build("2");
  await assert.rejects(
    install(s.mod, "install", {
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
  assertPass(await s.uninstall());
  assertFail(await s.uninstall());
  assert.deepEqual(readdirSync(s.tmlRoot), []);
});
for (const fault of ["pack receipt", "external change"]) {
  test("preserve " + fault, async (t) => {
    const s = registered(t);
    assertPass(await s.install());
    const r = join(s.mod, ".pi-mod.json");
    const other = join(s.save, "ResourcePacks", "coast");
    mkdirSync(other, { recursive: true });
    writeFileSync(join(other, "pack.json"), "{}");
    const hash = treeHash(other);
    writeFileSync(
      s.state,
      JSON.stringify({ ...s.paths, packRoot: join(s.save, "ResourcePacks") }),
    );
    if (fault === "pack receipt")
      writeFileSync(
        r,
        JSON.stringify({
          ...JSON.parse(readFileSync(r)),
          kind: "pack",
          hash,
          name: "coast",
          installedDir: "coast",
        }),
      );
    else writeFileSync(s.target, "external");
    const before = [readFileSync(r), readFileSync(s.target)];
    const result = await s.install();
    assertFail(result);
    assert.equal(result.details.reason, "INSTALL_CONFLICT");
    assert.equal(result.details.suggestedName, undefined);
    assertFail(await s.uninstall());
    assert.deepEqual([readFileSync(r), readFileSync(s.target)], before);
    assert.equal(treeHash(other), hash);
  });
}
// Adapted from AOTA 4d2fb22 scripts/test-mod-install.mjs.
for (const conflict of [
  "invalid receipt",
  "changed receipt",
  "changed backup",
  "wrong identity",
]) {
  test(`install preserves files after a conflict: ${conflict}`, async (t) => {
    const { mod, save, target, tmlRoot } = setup(t);
    const record = join(mod, ".pi-mod.json");
    await verified(mod);
    if (conflict === "invalid receipt") {
      writeFileSync(record, "null");
      await assert.rejects(install(mod, "install", { save }), /record/);
      assert.equal(readFileSync(record, "utf8"), "null");
      assert.ok(!existsSync(target));
      return;
    }
    await install(mod, "install", { save });
    if (conflict === "wrong identity")
      writeFileSync(
        record,
        JSON.stringify({
          ...JSON.parse(readFileSync(record)),
          name: "foreign",
        }),
      );
    const receipt = readFileSync(record);
    const beforeReceipt = () => {
      if (conflict === "changed receipt") writeFileSync(record, "external");
      if (conflict === "changed backup") {
        const backup = readdirSync(tmlRoot).find((f) =>
          f.startsWith(".previous-"),
        );
        writeFileSync(join(tmlRoot, backup), "external");
      }
    };
    await assert.rejects(
      install(mod, "uninstall", { save, beforeReceipt }),
      /Receipt mismatch|Installed copy changed|record/,
    );
    assert.ok(existsSync(target));
    if (conflict === "changed backup")
      assert.equal(readFileSync(target, "utf8"), "external");
    if (conflict === "changed receipt")
      assert.equal(readFileSync(record, "utf8"), "external");
    else assert.deepEqual(readFileSync(record), receipt);
    assert.deepEqual(readdirSync(tmlRoot), ["Coast.tmod"]);
  });
}

test("a concurrent uninstall cannot remove a project being updated", async (t) => {
  const { mod, save, target } = setup(t);
  await verified(mod);
  await install(mod, "install", { save });
  const updating = install(mod, "install", { save });
  const results = await Promise.allSettled([
    updating,
    install(mod, "uninstall", { save }),
  ]);
  assert.deepEqual(
    results.map((r) => r.status),
    ["fulfilled", "rejected"],
  );
  assert.ok(existsSync(target));
  await install(mod, "uninstall", { save });
});

// Registered tool assertions from AOTA 4d2fb22.
function assertPass({ content, details }) {
  assert.equal(details.ok, true, content);
  assert.match(content, /^PASS:/m);
  if (details.action === "install") assert.match(content, /^NEXT:/m);
  else assert.doesNotMatch(content, /^NEXT:/m);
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
    const out = await tools
      .get(tool)
      .execute("test", { modDir, action }, undefined, undefined, {
        cwd: s.cwd,
      });
    return { content: out.content[0].text, details: out.details };
  };
  return {
    ...s,
    validate: (modDir) => invoke("validate_mod", modDir),
    install: (modDir, action) => invoke("install_mod", modDir, action),
    uninstall: () => invoke("install_mod", undefined, "uninstall"),
  };
}

test("a conflicting panel path cannot redirect an install or uninstall", async (t) => {
  const s = registered(t);
  assertPass(await s.install());
  const original = readFileSync(s.target);
  const modInstallDir = join(s.save, "ResourcePacks");
  writeFileSync(s.state, JSON.stringify({ ...s.paths, modInstallDir }));
  assertFail(await s.install());
  assertFail(await s.uninstall());
  assert.deepEqual(readFileSync(s.target), original);
  assert(!existsSync(modInstallDir));
});

test("an invalid action cannot uninstall a registered mod", async (t) => {
  const s = registered(t);
  await verified(s.mod);
  assertPass(await s.install());
  await assert.rejects(s.install(undefined, "remove"), /INVALID_ACTION/);
  assert.ok(existsSync(s.target));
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
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";

// Simulate failures at the receipt and rename boundaries on Windows and macOS.
for (const action of ["install", "uninstall"]) {
  for (const fault of ["cleanup", "restore", "occupied"]) {
    test(`${action} reports ${fault} failure and preserves the previous copy`, async (t) => {
      const s = registered(t);
      await verified(s.mod);
      assertPass(await s.install());
      const record = join(s.mod, ".pi-mod.json");
      const previous = readFileSync(s.target, "utf8");
      const receipt = readFileSync(record);
      const dir = s.target;
      const updated = s.build("2");
      await verified(s.mod);
      const { renameSync: rename, rmSync: remove } = fs;
      const deny = () => {
        throw Object.assign(Error("access denied"), { code: "EACCES" });
      };
      const failReceipt = () => {
        if (fault === "occupied") {
          writeFileSync(s.target, "external");
        }
        deny();
      };
      const backupPrefix = join(s.tmlRoot, ".previous-");
      const mocks = [
        t.mock.method(fs, "rmSync", (path, opts) => {
          if (fault === "cleanup" && path.startsWith(backupPrefix)) deny();
          if (fault !== "cleanup" && path === record) failReceipt();
          return remove(path, opts);
        }),
        t.mock.method(fs, "renameSync", (from, to) => {
          if (fault !== "cleanup" && to === record) failReceipt();
          if (fault === "restore" && from.startsWith(backupPrefix)) deny();
          return rename(from, to);
        }),
      ];
      syncBuiltinESMExports();
      let result;
      try {
        result = await s.install(undefined, action);
      } finally {
        for (const m of mocks) m.mock.restore();
        syncBuiltinESMExports();
      }
      const backup = readdirSync(s.tmlRoot).find((f) =>
        f.startsWith(".previous-"),
      );
      assert.ok(backup);
      const path = join(s.tmlRoot, backup);
      assert.equal(readFileSync(path, "utf8"), previous);
      assert.ok(result.content.includes(path));
      assert.equal(result.details.ok, false);
      if (fault === "cleanup") {
        assert.match(result.content, /^PARTIAL:.*\nNEXT:/);
        assert.match(
          result.content,
          /NEXT: Check write access.*reported path.*before cleanup/,
        );
        assert.equal(result.details.reason, action.toUpperCase() + "_CLEANUP");
        assert.equal(result.details.installed, action === "install");
        assert.equal(result.details.verified, undefined);
        assert.equal(existsSync(record), action === "install");
        assert.equal(existsSync(s.target), action === "install");
        if (action === "install") {
          assert.equal(
            readFileSync(s.target, "utf8"),
            readFileSync(updated, "utf8"),
          );
          assert.notDeepEqual(readFileSync(record), receipt);
        }
      } else {
        assertFail(result);
        assert.equal(result.details.reason, "RESTORE_FAILED");
        assert.ok(result.content.includes(dir));
        assert.deepEqual(readFileSync(record), receipt);
        if (fault === "occupied")
          assert.equal(readFileSync(s.target, "utf8"), "external");
      }
    });
  }
}

for (const fault of [
  "stage collision",
  "receipt collision",
  "stage reused",
  "receipt reused",
]) {
  test(`rollback preserves unrelated files after ${fault}`, async (t) => {
    const s = registered(t);
    await verified(s.mod);

    const { writeFileSync: write, copyFileSync: copy } = fs;
    let external;
    const mocks = [
      t.mock.method(fs, "copyFileSync", (from, path, flags) => {
        if (
          fault === "stage collision" &&
          path.startsWith(join(s.tmlRoot, ".stage-"))
        ) {
          external = path;
          write(path, "external");
        }
        return copy(from, path, flags);
      }),
      t.mock.method(fs, "writeFileSync", (path, data, opts) => {
        if (path.startsWith(join(s.mod, ".pi-mod.json."))) {
          if (fault === "receipt collision") {
            external = path;
            write(path, "external");
          }
        }
        return write(path, data, opts);
      }),
    ];
    syncBuiltinESMExports();
    try {
      const beforeReceipt = () => {
        const name = readdirSync(s.mod).find((f) =>
          f.startsWith(".pi-mod.json."),
        );
        if (fault === "stage reused") {
          const stage = join(
            s.tmlRoot,
            ".stage-" + name.slice(".pi-mod.json.".length),
          );

          external = stage;
        } else if (fault === "receipt reused") {
          external = join(s.mod, name);
          fs.renameSync(external, external + ".moved");
        }
        write(external, "external");
        throw Error("injected");
      };
      await install(s.mod, "install", { save: s.save, beforeReceipt }).catch(
        (e) => assert.match(String(e), /injected|EEXIST/),
      );
    } finally {
      for (const m of mocks) m.mock.restore();
      syncBuiltinESMExports();
    }
    assert.ok(external);

    assert.equal(readFileSync(external, "utf8"), "external");
    assert.ok(!existsSync(join(s.mod, ".pi-mod.json")));
  });
}

test("workspace aliases share the installation lock", async (t) => {
  const s = registered(t);
  await verified(s.mod);
  assertPass(await s.install());
  const alias = mkdtempSync(join(tmpdir(), "workspace-alias-"));
  t.after(() => rmSync(alias, { recursive: true, force: true }));
  symlinkSync(s.cwd, join(alias, "workspace"), "junction");
  const updating = s.install();
  const result = await install(
    join(alias, "workspace", "your_mods", "coast"),
    "uninstall",
    { save: s.save },
  ).catch((e) => String(e));
  const updated = await updating;
  assert.match(String(result), /in progress/);
  assertPass(updated);
  assert.match(updated.content, /did not change which mods the player enabled/);
});

test(
  "Windows install receipts survive a differently cased project path",
  {
    skip: process.platform !== "win32",
  },
  async (t) => {
    const s = setup(t);
    const alias = join(s.cwd, "your_mods", "COAST");
    await verified(s.mod);
    assert((await install(s.mod, "install", { save: s.save })).ok);
    assert((await install(alias, "uninstall", { save: s.save })).ok);
    assert(!existsSync(s.target));
    assert((await install(alias, "install", { save: s.save })).ok);
    assert((await install(s.mod, "uninstall", { save: s.save })).ok);
  },
);

test(
  "a legacy Windows receipt keeps its verified install name across upgrades",
  {
    skip: process.platform !== "win32",
  },
  async (t) => {
    const s = setup(t);
    const receipt = join(s.mod, ".pi-mod.json");
    await verified(s.mod);
    assert((await install(s.mod, "install", { save: s.save })).ok);
    const original = JSON.parse(readFileSync(receipt, "utf8"));
    const legacy = {
      ...original,
      project: "COAST",
    };
    writeFileSync(receipt, JSON.stringify(legacy));
    assert((await install(s.mod, "install", { save: s.save })).ok);
    assert.deepEqual(JSON.parse(readFileSync(receipt, "utf8")), legacy);
    const other = join(s.cwd, "your_mods", "other");
    symlinkSync(s.mod, other, "junction");
    writeFileSync(
      receipt,
      JSON.stringify({
        ...legacy,
        project: "other",
        name: "other",
        installedDir: "other",
      }),
    );
    await assert.rejects(
      install(s.mod, "uninstall", { save: s.save }),
      /Receipt mismatch|LINK/,
    );
    assert(existsSync(s.target));
    writeFileSync(receipt, JSON.stringify(legacy));
    assert((await install(s.mod, "uninstall", { save: s.save })).ok);
    assert(!existsSync(s.target));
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
  assert.equal(result.details.detail, "Internal name taken: Sunset.tmod");
  assert.deepEqual(readFileSync(other), bytes);
  assert.deepEqual(readdirSync(tmlRoot), ["Sunset.tmod"]);
  assert.ok(!existsSync(join(mod, ".pi-mod.json")));
});

function assertNameConflict(result, suggestedName) {
  assertFail(result);
  assert.equal(result.details.reason, "NAME_CONFLICT");
  assert.equal(result.details.name, "Coast");
  assert.equal(result.details.suggestedName, suggestedName);
  assert.deepEqual(result.content.split("\n"), [
    "FAIL: " + result.details.detail,
    `Suggested internal name: ${suggestedName}.`,
    "The existing mod was left unchanged.",
    "NEXT: For a new mod, follow mod-installer to rename the internal identity. Run validate_mod, repeat the relevant tests and retry install_mod. For an existing mod or uncertain ownership, stop and report the conflict.",
  ]);
}

test("first install respects an occupied filename and skips taken suggestions", async (t) => {
  const s = registered(t);
  mkdirSync(s.tmlRoot, { recursive: true });
  writeFileSync(s.target, tmodBytes("Sunset"));
  writeFileSync(join(s.tmlRoot, "Coast_pimod.tmod"), tmodBytes("Beach"));
  writeFileSync(join(s.tmlRoot, "Ocean.tmod"), tmodBytes("Coast_pimod2"));
  const before = treeHash(s.tmlRoot);
  const result = await s.install();
  assertNameConflict(result, "Coast_pimod3");
  assert.equal(result.details.detail, "Install target occupied: " + s.target);
  assert.equal(treeHash(s.tmlRoot), before);
  assert.ok(!existsSync(join(s.mod, ".pi-mod.json")));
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
  assertNameConflict(result, "Coast_pimod2");
  assert.equal(
    result.details.detail,
    "Internal name taken by a Workshop mod: Coast.",
  );
  assert.equal(treeHash(tmlWorkshopDir), before);
  assert.ok(!existsSync(s.target));
  assert.ok(!existsSync(join(s.mod, ".pi-mod.json")));
});

test("Workshop links are skipped and a later collision blocks updates without renaming", async (t) => {
  const s = registered(t);
  const tmlWorkshopDir = join(s.cwd, "workshop");
  const outside = join(s.cwd, "outside");
  mkdirSync(tmlWorkshopDir);
  mkdirSync(outside);
  writeFileSync(join(outside, "Another.tmod"), tmodBytes("Coast"));
  symlinkSync(outside, join(tmlWorkshopDir, "12345"), "junction");
  writeFileSync(s.state, JSON.stringify({ ...s.paths, tmlWorkshopDir }));
  assertPass(await s.install());
  const before = readFileSync(s.target);
  s.build("2");
  const item = join(tmlWorkshopDir, "23456");
  mkdirSync(item);
  writeFileSync(join(item, "Other.tmod"), tmodBytes("Coast"));
  const result = await s.install();
  assertFail(result);
  assert.equal(result.details.reason, "INSTALL_CONFLICT");
  assert.equal(result.details.suggestedName, undefined);
  assert.deepEqual(readFileSync(s.target), before);
  assertPass(await s.uninstall());
  assert.deepEqual(readFileSync(join(item, "Other.tmod")), tmodBytes("Coast"));
});

test("a changed landed package preserves the prior receipt and backup", async (t) => {
  const s = registered(t);
  assertPass(await s.install());
  const record = join(s.mod, ".pi-mod.json");
  const prior = readFileSync(record);
  s.build("2");
  const external = tmodBytes("Coast", "3");
  const result = await install(s.mod, "install", {
    save: s.save,
    beforeReceipt: () => writeFileSync(s.target, external),
  });
  assert.equal(result.reason, "RESTORE_FAILED");
  assert.deepEqual(readFileSync(s.target), external);
  assert.deepEqual(readFileSync(record), prior);
  const backup = readdirSync(s.tmlRoot).find((f) => f.startsWith(".previous-"));
  assert.deepEqual(readFileSync(join(s.tmlRoot, backup)), readFileSync(s.file));
});

function assertInstalled(
  { content, details },
  root,
  name,
  enabled,
  presets = [],
  displayName = name,
) {
  const installedPath = join(root, name + ".tmod");
  const next =
    enabled === null
      ? "check Manage Mods, enable the mod if needed, and reload mods."
      : enabled
        ? "reload mods to apply the installed version."
        : "enable the mod in Manage Mods and reload mods.";
  const text = [
    "PASS: Installed and verified " + name + ".",
    "Display name: " + displayName,
    "Internal name: " + name,
    "Installed path: " + installedPath,
    "Enabled: " + (enabled === null ? "unknown" : enabled ? "yes" : "no"),
    "The tool did not change which mods the player enabled.",
    ...presets,
    "NEXT: Ask the player to " + next,
  ].join("\n");
  assert.equal(content, text);
  assert.deepEqual(details, {
    ok: true,
    action: "install",
    installed: true,
    verified: true,
    name,
    displayName,
    installedPath,
    enabled,
    text,
  });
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
  assertPass(await s.uninstall());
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
  const players = join(root, "Players"), worlds = join(root, "Worlds");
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
  writeFileSync(join(s.mod, "worlds", "inland", "working", "world.wld"), "edit");
  const result = await s.install();
  assertFail(result);
  assert.equal(result.details.reason, "STALE_PRESETS");
  assert.equal(result.content, stalePresetText);
  assert.deepEqual([readFileSync(receipt), readFileSync(s.target)], prior);
  assertPass(await s.uninstall());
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
    assert.equal(conflict.details.suggestedName, name.slice(0, 121) + "_pimod");
    assert.ok(!existsSync(join(s.mod, ".pi-mod.json")));
    const suggested = conflict.details.suggestedName;
    writeFileSync(nameFile, suggested + "\n");
    assertFail(await s.install());
    assert.ok(!existsSync(join(s.tmlRoot, suggested + ".tmod")));
    const artifact = presetBuild(s, entries, [], ["inland"], suggested);

    assertInstalled(await s.install(), s.tmlRoot, suggested, false, [
      "Bundled players: 0",
      "Bundled worlds: 1",
      "These presets are imported when the mod loads. Existing saves are preserved.",
    ], "coast");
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
  writeFileSync(join(s.src, "build.txt"), "version = 2.0\r\ndisplayName = Côte = Coast\r\n");
  s.build("2");
  assertInstalled(await s.install(), s.tmlRoot, "Coast", false, [], "Côte = Coast");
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

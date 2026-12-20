import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { tmodBytes } from "./fixtures/tmod.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:net";
import { once } from "node:events";
import { checkRecipe, checkEvent, listeners } from "../tools/headless-test/run.ts";
import { managed, prepare } from "../.pi/lib/tml-build.ts";

test("world probe reports the exact numeric loopback listener", async (t) => {
  const server = createServer();
  t.after(() => server.close());
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address();
  assert.deepEqual(listeners(process.pid, port), ["127.0.0.1:" + port]);
});

const expected = { run: "fresh", name: "LabClay", count: 7 };
const hit = {
  owner: "LabClay",
  active: true,
  product: 133,
  quantity: 1,
  ingredients: [{ type: 2, count: 7 }],
  tiles: [],
  conditions: 0,
  groups: [],
};
const receipt = {
  run: "fresh",
  loaded: ["LabClay", "LabObserver", "ModLoader"],
  dedicated: true,
  hits: [hit],
  clay: 133,
  dirt: 2,
};
test("recipe requires a fresh receipt and exactly one matching recipe", () => {
  checkRecipe(receipt, expected);
  for (const bad of [
    { run: "old" },
    { hits: [] },
    { hits: [hit, hit] },
    { loaded: [] },
    { hits: [{ ...hit, conditions: 1 }] },
  ])
    assert.throws(() => checkRecipe({ ...receipt, ...bad }, expected));
  for (const count of [undefined, 0, 8])
    assert.throws(() => checkRecipe(receipt, { ...expected, count }));
});
test("a custom recipe requires a nonempty exact list of observed records", () => {
  const other = { ...hit, product: 50, quantity: 2 };
  const assertion = { run: receipt.run, name: hit.owner, count: [other] };
  checkRecipe({ ...receipt, hits: [other] }, assertion);
  assert.throws(() => checkRecipe(receipt, assertion));
  assert.throws(() =>
    checkRecipe({ ...receipt, hits: [] }, { ...assertion, count: [] }),
  );
});
test("stale world event cannot acknowledge a command", () => {
  assert.throws(() =>
    checkEvent({ run: "old" }, "fresh", 0, "observe", "world", "LabClay"),
  );
});
test("timeout stops only owned child and waits for close", async () => {
  let child;
  await assert.rejects(
    managed(
      process.execPath,
      ["-e", "setInterval(()=>{},1000)"],
      {},
      100,
      (p) => {
        child = p;
      },
    ),
    /timeout/,
  );
  assert.ok(child.exitCode !== null || child.signalCode !== null);
});

import {
  cpSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { sha, treeHash, validate, verified } from "../.pi/lib/mod-artifacts.ts";

test("isolated loader protects the user PATH and sets the macOS native library path", (t) => {
  const root = mkdtempSync(join(tmpdir(), "loader environment "));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const tmlDir = join(root, "install");
  const libraries = join("Libraries", "Native", "OSX");
  mkdirSync(join(tmlDir, libraries), { recursive: true });
  mkdirSync(join(tmlDir, "Content"));
  for (const name of [
    "tModLoader.dll",
    "tModLoader.deps.json",
    "tModLoader.runtimeconfig.json",
    "tMLMod.targets",
  ])
    writeFileSync(join(tmlDir, name), "fixture");
  const isolated = prepare(tmlDir, join(root, "run"));
  const received = execFileSync(process.execPath, [
    "-p", "process.env.DOTNET_ADD_GLOBAL_TOOLS_TO_PATH",
  ], { env: isolated.env, encoding: "utf8", windowsHide: true });
  assert.equal(received.trim(), "false");
  assert.equal(
    isolated.env.DYLD_LIBRARY_PATH,
    process.platform === "darwin" ? join(isolated.cwd, libraries) : undefined,
  );
  if (process.platform === "darwin") {
    const target = join(tmlDir, libraries, "libSDL2-2.0.0.dylib");
    const alias = join(tmlDir, libraries, "libSDL2.dylib");
    writeFileSync(target, "SDL");
    symlinkSync(target, alias);
    const copy = prepare(tmlDir, join(root, "alias"));
    const staged = join(copy.cwd, libraries, "libSDL2.dylib");
    assert(lstatSync(staged).isFile());
    assert.equal(readFileSync(staged, "utf8"), "SDL");
    assert(lstatSync(alias).isSymbolicLink());
    rmSync(alias);
    symlinkSync(join(tmlDir, "tModLoader.dll"), alias);
    assert.throws(() => prepare(tmlDir, join(root, "outside")), /Loader link/);
    rmSync(alias);
    symlinkSync(target, join(tmlDir, libraries, "other.dylib"));
    assert.throws(() => prepare(tmlDir, join(root, "other")), /Loader link/);
  }
});

test("the host and the headless runner can use aliases of the same workspace", async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "runner alias "));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const dir = join(cwd, "your_mods", "probe");
  const tmlDir = process.env.TML_DIAGNOSTIC_DIR || cwd;
  const tmlAssembly = join(tmlDir, "tModLoader.dll");
  if (!process.env.TML_DIAGNOSTIC_DIR) writeFileSync(tmlAssembly, "fixture");
  writeFileSync(
    join(cwd, ".gamer-agent.local.json"),
    JSON.stringify({ tmlDir, tmlAssembly }),
  );
  cpSync("reference/example_mod/clay_recipe", dir, { recursive: true });
  let alias = realpathSync.native(dir);
  if (alias === dir && process.platform === "win32")
    alias = join(cwd, "your_mods", "PROBE");
  const name = "EarthToClay";
  if (process.env.TML_DIAGNOSTIC_DIR) {
    for (const [input, output] of [[dir, alias], [alias, dir]]) {
      const result = await validate(input);
      assert(result.ok, result.text);
      assert.equal((await verified(output)).name, name);
    }
  } else {
    const mod = realpathSync.native(dir);
    const validation = join(mod, "obj", "validation");
    const id = randomUUID();
    const mods = join(validation, id, "save", "Mods");
    const artifact = join(mods, name + ".tmod");
    mkdirSync(mods, { recursive: true });
    writeFileSync(artifact, tmodBytes(name));
    writeFileSync(join(validation, "current.json"), JSON.stringify({
      ok: true, mod, id, kind: "tml", name, tmlDir, artifact,
      loaderHash: sha(tmlAssembly), artifactHash: sha(artifact),
      inputHash: treeHash(join(mod, "src", name)),
    }));
    assert.equal((await verified(alias)).name, name);
    assert.equal((await verified(dir)).name, name);
  }
  writeFileSync(join(dir, "src", name, "build.txt"), "version = 9.0");
  await assert.rejects(verified(alias), /changed input/);
});

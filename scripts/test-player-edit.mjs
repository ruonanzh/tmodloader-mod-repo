import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs, {
  existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync,
} from "node:fs";
import { registerHooks, syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

const editUrl = new URL("../tools/player/edit.mjs", import.meta.url).href;
const nativeKey = Symbol.for("test-player-edit.generate");
let generate;
globalThis[nativeKey] = args => generate(args);
const nativeUrl = "data:text/javascript," + encodeURIComponent(
  'export const generate = globalThis[Symbol.for("test-player-edit.generate")];',
);
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "./native.mjs" && context.parentURL === editUrl) {
      return { url: nativeUrl, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
const { create, open, readSavedPlayer, save } = await import(editUrl);
hooks.deregister();
test.after(() => delete globalThis[nativeKey]);
test.beforeEach(() => { generate = () => assert.fail("Native generation should not run"); });

const working = { plr: "working/player.plr", tplr: "working/player.tplr" };
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const generatePair = ({ input, outputPath }) => {
  for (const ext of Object.keys(working)) {
    writeFileSync(join(dirname(outputPath), "player." + ext), JSON.stringify({ ext, input }));
  }
  return { ...input };
};

function fixture(t) {
  const workspace = realpathSync(mkdtempSync(join(tmpdir(), "tml-player-test-")));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  const projectDir = join(workspace, "your_mods", "Example");
  mkdirSync(projectDir, { recursive: true });
  return { workspace, projectDir };
}

test("creation is local to the draft and does not need tModLoader", async t => {
  const { projectDir } = fixture(t);
  const input = { name: "Scout", inventory: [{ slot: 0, id: 8, stack: 25 }] };
  const first = await create(input, { projectDir, id: "scout" });
  const second = await create(input, { projectDir, id: "second" });
  first.inventory[0].stack = 10;
  assert.equal(second.inventory[0].stack, 25);
  assert.equal(input.inventory[0].stack, 25);
  assert.deepEqual(readdirSync(projectDir), []);
});

test("save rejects invalid or detached drafts before starting a loader", async t => {
  const { projectDir } = fixture(t);
  const player = await create({ name: "Scout" }, { projectDir });
  await assert.rejects(save({ ...player }), /returned by create or open/);
  player.name = "";
  await assert.rejects(save(player), /player name/i);
  assert.deepEqual(readdirSync(projectDir), []);
});

test("rejects traversal and linked player directories", async t => {
  const { workspace, projectDir } = fixture(t);
  await assert.rejects(async () => create({ name: "Scout" }, { projectDir, id: "../scout" }), /player ID/i);
  symlinkSync(workspace, join(projectDir, "players"), "junction");
  await assert.rejects(async () => open(join(projectDir, "players", "scout", "project.player.json")), /LINK/);
});

function savedFixture(t) {
  const { workspace, projectDir } = fixture(t);
  const dir = join(projectDir, "players", "scout");
  const path = join(dir, "project.player.json");
  mkdirSync(join(dir, "working"), { recursive: true });
  const hashes = {};
  for (const [ext, file] of Object.entries(working)) {
    writeFileSync(join(dir, file), ext);
    hashes[ext] = hash(ext);
  }
  const player = { name: "Scout", life: 120, maxLife: 120 };
  const manifest = { version: 1, id: "scout", player, working, hashes };
  writeFileSync(path, JSON.stringify(manifest));
  return { workspace, projectDir, dir, path, player, manifest };
}

test("open reads the definition and save refuses to overwrite a changed working file", async t => {
  const { workspace, projectDir, dir, path, player } = savedFixture(t);
  assert.deepEqual(await open(path), player);
  await assert.rejects(create(player, { projectDir, id: "scout" }), /already exists/);

  const plrPath = join(dir, working.plr);
  writeFileSync(plrPath, "changed");
  rmSync(join(dir, working.tplr));
  const draft = await open(path, { tmlDir: workspace });
  assert.deepEqual(draft, player);
  assert.deepEqual(readSavedPlayer(path).manifest.player, player);
  draft.life = 110;
  await assert.rejects(save(draft), /Working player files changed.*player\.plr/);
  assert.equal(readFileSync(plrPath, "utf8"), "changed");
  assert.ok(!existsSync(join(dir, working.tplr)));

  writeFileSync(plrPath, "plr");
  generate = args => {
    writeFileSync(plrPath, "changed during generation");
    return generatePair(args);
  };
  await assert.rejects(save(draft), /Working player files changed.*player\.plr/);
  assert.equal(readFileSync(plrPath, "utf8"), "changed during generation");
  assert.ok(!existsSync(join(dir, working.tplr)));
});

for (const missing of [[working.plr], [working.tplr], Object.values(working), ["working"]]) {
  test("save regenerates " + missing.join(" and "), async t => {
    const { workspace, dir, path, player } = savedFixture(t);
    for (const file of missing) rmSync(join(dir, file), { recursive: file === "working" });
    const draft = await open(path, { tmlDir: workspace });
    assert.deepEqual(draft, player);
    assert.deepEqual(readSavedPlayer(path).manifest.player, player);
    for (const file of missing) assert.ok(!existsSync(join(dir, file)));

    generate = generatePair;
    await save(draft);
    for (const [ext, file] of Object.entries(working)) {
      const bytes = readFileSync(join(dir, file));
      assert.deepEqual(JSON.parse(bytes), { ext, input: player });
      assert.equal(readSavedPlayer(path).manifest.hashes[ext], hash(bytes));
    }
    rmSync(join(dir, "working"), { recursive: true });
    draft.life = 110;
    const result = await save(draft);
    assert.equal(result.summary.life, 110);
    assert.equal(JSON.parse(readFileSync(result.plrPath)).input.life, 110);
    assert.equal(JSON.parse(readFileSync(result.tplrPath)).input.life, 110);
    assert.equal((await open(path)).life, 110);
  });
}

test("save rejects linked working directories and open rejects redirected paths", async t => {
  const { workspace, dir, path, player, manifest } = savedFixture(t);
  writeFileSync(path, JSON.stringify({ ...manifest, working: { ...working, plr: "../player.plr" } }));
  await assert.rejects(open(path), /Unexpected working paths/);
  writeFileSync(path, JSON.stringify(manifest));
  rmSync(join(dir, "working"), { recursive: true });
  symlinkSync(workspace, join(dir, "working"), "junction");
  const draft = await open(path);
  assert.deepEqual(draft, player);
  await assert.rejects(save(draft), /LINK/);
  assert.ok(!existsSync(join(workspace, "player.plr")));
});

test("save rejects concurrent calls and rechecks the manifest before publishing", async t => {
  const { workspace, dir, path } = savedFixture(t);
  rmSync(join(dir, "working"), { recursive: true });
  const first = await open(path, { tmlDir: workspace });
  const second = await open(path, { tmlDir: workspace });
  const reached = Promise.withResolvers();
  const finish = Promise.withResolvers();
  generate = async args => {
    reached.resolve();
    await finish.promise;
    return generatePair(args);
  };
  first.life = 110;
  const pending = save(first);
  const rejected = assert.rejects(pending, /manifest changed since opening/i);
  await Promise.race([reached.promise, pending]);
  await assert.rejects(save(first), /already saving/);
  generate = generatePair;
  second.life = 115;
  await save(second);
  finish.resolve();
  await rejected;
  assert.equal((await open(path)).life, 115);
  assert.equal(JSON.parse(readFileSync(join(dir, working.plr))).input.life, 115);
});

for (const missing of [working.plr, "working"]) {
  test("save rolls back a publication error when " + missing + " was absent", async t => {
    const { workspace, dir, path } = savedFixture(t);
    const originalManifest = readFileSync(path);
    rmSync(join(dir, missing), { recursive: missing === "working" });
    const draft = await open(path, { tmlDir: workspace });
    draft.life = 110;
    generate = generatePair;
    const rename = fs.renameSync;
    const fault = t.mock.method(fs, "renameSync", (from, to) => {
      if (to === path) throw Error("Simulated publication error");
      rename(from, to);
    });
    syncBuiltinESMExports();
    try {
      await assert.rejects(save(draft), /Simulated publication error/);
    } finally {
      fault.mock.restore();
      syncBuiltinESMExports();
    }
    assert.deepEqual(readFileSync(path), originalManifest);
    assert.ok(!existsSync(join(dir, missing)));
    if (missing !== "working") assert.equal(readFileSync(join(dir, working.tplr), "utf8"), "tplr");
    assert.deepEqual(readdirSync(dirname(dir)), ["scout"]);
    assert.equal((await save(draft)).summary.life, 110);
  });
}

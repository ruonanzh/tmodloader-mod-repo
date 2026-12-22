import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { create, open, save } from "../tools/player/edit.mjs";

function fixture(t) {
  const workspace = mkdtempSync(join(tmpdir(), "tml-player-test-"));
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

test("open loads the saved editable model without a loader and detects a changed pair", async t => {
  const { projectDir } = fixture(t);
  const dir = join(projectDir, "players", "scout");
  const path = join(dir, "project.player.json");
  const working = { plr: "working/player.plr", tplr: "working/player.tplr" };
  const hashes = {};
  mkdirSync(join(dir, "working"), { recursive: true });
  for (const [ext, file] of Object.entries(working)) {
    writeFileSync(join(dir, file), ext);
    hashes[ext] = createHash("sha256").update(ext).digest("hex");
  }
  const player = { name: "Scout", life: 120, maxLife: 120 };
  writeFileSync(path, JSON.stringify({ version: 1, id: "scout", player, working, hashes }));
  assert.deepEqual(await open(path), player);
  await assert.rejects(create(player, { projectDir, id: "scout" }), /already exists/);

  const draft = await open(path);
  draft.life = 110;
  writeFileSync(join(dir, working.plr), "changed");
  await assert.rejects(open(path), /Working player files changed/);
  await assert.rejects(save(draft), /Working player files changed/);
});

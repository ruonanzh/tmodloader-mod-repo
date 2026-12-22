import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { sha } from "../.pi/lib/mod-artifacts.ts";
import { open } from "../tools/player/edit.mjs";
import { renderPlayer } from "../tools/player/render.mjs";

function fixture(t) {
  const workspace = mkdtempSync(join(tmpdir(), "tml-player-render-"));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  const projectDir = join(workspace, "your_mods", "Character Sheets");
  const dir = join(projectDir, "players", "starter");
  const manifestPath = join(dir, "project.player.json");
  const working = { plr: "working/player.plr", tplr: "working/player.tplr" };
  mkdirSync(join(dir, "working"), { recursive: true });
  const hashes = Object.fromEntries(Object.entries(working).map(([ext, file]) => {
    const path = join(dir, file);
    writeFileSync(path, ext);
    return [ext, sha(path)];
  }));
  const player = { name: "Starter" };
  const manifest = { version: 1, id: "starter", player, working, hashes };
  function writeManifest(extra) {
    writeFileSync(manifestPath, JSON.stringify({ ...manifest, ...extra }));
  }
  writeManifest();
  return { dir, manifestPath, player, projectDir, workspace, writeManifest };
}

test("legacy manifests remain editable but require another save to render", async (t) => {
  const { manifestPath, player, writeManifest } = fixture(t);
  assert.deepEqual(await open(manifestPath), player);
  await assert.rejects(renderPlayer(manifestPath), /verified summary.*save/i);
  writeManifest({ summary: [] });
  await assert.rejects(renderPlayer(manifestPath), /verified summary.*save/i);
});

test("renderer checks the working pair before using a stored summary", async (t) => {
  const { dir, manifestPath, player, writeManifest } = fixture(t);
  writeManifest({ summary: player });
  writeFileSync(join(dir, "working/player.tplr"), "changed");
  await assert.rejects(renderPlayer(manifestPath), /Working player files changed/i);
});

test("renderer rejects linked preview paths and leaves the target alone", async (t) => {
  const { manifestPath, player, projectDir, workspace, writeManifest } = fixture(t);
  writeManifest({ summary: player });
  const preview = join(projectDir, ".preview");
  const external = join(workspace, "player-starter.modpage.html");
  writeFileSync(external, "untouched");
  symlinkSync(workspace, preview, "junction");
  await assert.rejects(renderPlayer(manifestPath), /LINK/);
  rmSync(preview);
  mkdirSync(preview);
  symlinkSync(workspace, join(preview, "player-starter.modpage.html"), "junction");
  await assert.rejects(renderPlayer(manifestPath), /LINK/);
  assert.equal(readFileSync(external, "utf8"), "untouched");
});

test("CLI rejects an unsupported language before rendering", (t) => {
  const { manifestPath } = fixture(t);
  const result = spawnSync(process.execPath, [
    join(import.meta.dirname, "../tools/player/render.mjs"),
    "--player", manifestPath, "--lang", "ja",
  ], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /language.*en.*zh/i);
  assert.equal(result.stdout, "");
});

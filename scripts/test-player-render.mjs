import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { encodePng } from "../.pi/lib/art-png.ts";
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

test("renderer uses the last verified summary without a game install or intact working pair", async (t) => {
  const { dir, manifestPath, writeManifest } = fixture(t);
  writeManifest({ summary: {
    name: "Verified Starter", life: 58, maxLife: 120, hairColor: "#3B7C99",
    inventory: [{ slot: 0, id: 3507, stack: 1, prefix: 36 }],
    armor: [{ slot: 0, id: 88, stack: 1 }],
    buffs: [{ slot: 0, id: 2, time: 3900 }],
  } });

  for (const changeWorkingPair of [
    () => writeFileSync(join(dir, "working/player.tplr"), "changed"),
    () => rmSync(join(dir, "working"), { recursive: true }),
  ]) {
    changeWorkingPair();
    const { pagePath } = await renderPlayer(manifestPath, { lang: "zh" });
    const html = readFileSync(pagePath, "utf8");
    assert.match(html, /<h1>Verified Starter<\/h1>/);
    assert.match(html, /lang="zh-CN"/);
    assert.match(html, /\u6700\u8fd1\u4e00\u6b21\u9a8c\u8bc1/);
    assert.match(html, /58 \/ 120/);
    assert.match(html, /#3B7C99/);
    assert.match(html, /\u9510\u5229 \u94dc\u77ed\u5251/);
    assert.match(html, /\u6316\u77ff\u5934\u76d4/);
    assert.match(html, /\u518d\u751f/);
    assert.match(html, /1:05/);
    assert.doesNotMatch(html, /<figure>|<img src=|data-inventory-slot=/);
  }
});

test("renderer keeps local icons and names when Terraria artwork is unavailable", async (t) => {
  const { manifestPath, player, projectDir, workspace, writeManifest } = fixture(t);
  const gameDir = join(workspace, "Terraria");
  const gameAssembly = join(gameDir, "Terraria.exe");
  const images = join(gameDir, "Content", "Images");
  mkdirSync(images, { recursive: true });
  writeFileSync(gameAssembly, "fixture");
  writeFileSync(join(images, "Item_8.xnb"), "not an XNB");
  writeFileSync(join(workspace, ".gamer-agent.local.json"), JSON.stringify({ gameDir, gameAssembly }));
  const modRoot = join(projectDir, "src", "ProjectMod");
  mkdirSync(join(modRoot, "Localization"), { recursive: true });
  writeFileSync(join(modRoot, "Keepsake.cs"), "namespace ProjectMod; public class Keepsake : ModItem { }");
  writeFileSync(join(modRoot, "Keepsake.png"), encodePng({ width: 1, height: 1, rgba: Buffer.from([0, 0, 0, 255]) }));
  writeFileSync(join(modRoot, "Localization", "en-US_Mods.ProjectMod.Items.hjson"),
    "Keepsake: { DisplayName: Local keepsake\n}");
  writeManifest({ summary: { ...player,
    inventory: [
      { slot: 0, id: 8, stack: 10 },
      { slot: 1, id: 6000, mod: "ProjectMod", name: "Keepsake", stack: 1 },
      { slot: 2, id: 6001, mod: "ProjectMod", name: "Unknown", stack: 1 },
    ],
  } });

  const { pagePath } = await renderPlayer(manifestPath);
  const html = readFileSync(pagePath, "utf8");
  assert.match(html, /<img src="data:image\/png;base64,/);
  assert.match(html, /Local keepsake/);
  assert.match(html, /Torch/);
  assert.match(html, /ProjectMod\/Unknown/);
  assert.doesNotMatch(html, /<figure>/);
});

test("renderer leaves the prior preview intact if the summary revision changes", async (t) => {
  const { manifestPath, player, writeManifest } = fixture(t);
  writeManifest({ summary: player });
  const { pagePath } = await renderPlayer(manifestPath);
  const previous = readFileSync(pagePath, "utf8");
  const pending = renderPlayer(manifestPath);
  writeManifest({ summary: { name: "Changed" } });
  await assert.rejects(pending, /Player changed while rendering/);
  assert.equal(readFileSync(pagePath, "utf8"), previous);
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

test("CLI creates and links a standalone preview from the stored summary", (t) => {
  const { dir, manifestPath, projectDir, writeManifest } = fixture(t);
  writeManifest({ summary: { name: "Offline Starter", life: 40, maxLife: 120 } });
  rmSync(join(dir, "working"), { recursive: true });
  const result = spawnSync(process.execPath, [
    join(import.meta.dirname, "../tools/player/render.mjs"),
    "--player", manifestPath,
  ], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /\[Player Mod Page\]\(your_mods\/Character%20Sheets\/\.preview\/player-starter\.modpage\.html\)/);
  assert.match(readFileSync(join(projectDir, ".preview", "player-starter.modpage.html"), "utf8"),
    /<h1>Offline Starter<\/h1>/);
});

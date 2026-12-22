import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { parseArgs } from "node:util";
import { markdownPath } from "../../.pi/lib/asset-worker.ts";
import { readPaths, vanillaContentDir } from "../../.pi/lib/game-paths.ts";
import { requirePlain } from "../../.pi/lib/mod-artifacts.ts";
import { readSavedPlayer } from "./edit.mjs";

function previewContentDir(workspace) {
  try {
    const { gameDir, gameAssembly } = readPaths(workspace);
    if (!gameDir || !gameAssembly) return;
    const contentDir = vanillaContentDir(gameDir, gameAssembly);
    if (statSync(join(contentDir, "Images"), { throwIfNoEntry: false })?.isDirectory()) return contentDir;
  } catch {
    // Installation settings and game artwork are optional for a saved preview.
  }
}

export async function renderPlayer(manifestPath, { lang = "en", expectedRevision } = {}) {
  assert.ok(lang === "en" || lang === "zh", "Expected preview language en or zh");
  const { ctx, manifest, revision } = readSavedPlayer(manifestPath);
  if (expectedRevision !== undefined) {
    assert.equal(revision, expectedRevision, "Player changed before the preview could render");
  }
  const { summary } = manifest;
  assert.ok(
    summary && typeof summary.name === "string" && summary.name.trim(),
    "Missing verified summary. Open and save the preset again to render its preview.",
  );
  const previewDir = join(ctx.root, ".preview");
  const filename = `player-${ctx.id}.modpage.html`;
  const pagePath = join(previewDir, filename);
  function checkDestination() {
    const dir = requirePlain(previewDir);
    assert.ok(!dir || dir.isDirectory(), "Expected a .preview directory");
    const page = requirePlain(pagePath);
    assert.ok(!page || page.isFile(), "Expected a player preview file");
  }
  checkDestination();
  const contentDir = previewContentDir(ctx.workspace);
  const [portraits, assets, { playerPage }] = await Promise.all([
    contentDir && import("./portrait.mjs")
      .then(({ portrait }) => portrait(summary, { contentDir }))
      .catch(() => ({})),
    import("./assets.mjs")
      .then(({ playerAssets }) => playerAssets(summary, { contentDir, projectDir: ctx.root, lang }))
      .catch(() => ({ warnings: ["Item and buff artwork is unavailable."] })),
    import("./page.mjs"),
  ]);
  const { base, equipped, warnings: portraitWarnings = [] } = portraits ?? {};
  const { items, buffs, warnings: assetWarnings } = assets;
  const appearanceWarnings = base || equipped ? portraitWarnings : ["Portrait artwork is unavailable."];
  const warnings = [...new Set([...appearanceWarnings, ...assetWarnings])];
  const html = playerPage({ summary, base, equipped, warnings, items, buffs, lang });

  assert.equal(readSavedPlayer(manifestPath).revision, revision, "Player changed while rendering the preview");
  checkDestination();
  mkdirSync(previewDir, { recursive: true });
  const staging = mkdtempSync(join(previewDir, ".player-"));
  try {
    const tempPage = join(staging, filename);
    writeFileSync(tempPage, html, "utf8");
    renameSync(tempPage, pagePath);
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
  return { pagePath, warnings };
}

if (import.meta.main) {
  try {
    const { values } = parseArgs({ options: { player: { type: "string" }, lang: { type: "string" } } });
    assert.ok(values.player, "Usage: node tools/player/render.mjs --player MANIFEST_PATH [--lang en|zh]");
    const { pagePath, warnings } = await renderPlayer(values.player, { lang: values.lang });
    const { ctx } = readSavedPlayer(values.player);
    const link = markdownPath(relative(ctx.workspace, pagePath).split(sep).join("/"));
    for (const warning of warnings) console.error("WARN: " + warning);
    console.log(`[Player Mod Page](${link})`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

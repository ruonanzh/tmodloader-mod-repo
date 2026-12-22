import assert from "node:assert/strict";
import { renderArtCard } from "../tools/art-card/render.ts";
import { encodePng } from "../.pi/lib/art-png.ts";
import { runInNewContext } from "node:vm";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(root, path), "utf8");
const manifest = JSON.parse(
  read("editors/terraria_mod_page/.editor.tool.json"),
);
assert.equal(manifest.apiVersion, 1);
assert.equal(manifest.id, "terraria_mod_page");
assert.equal(manifest.name, "Terraria mod page");
assert.equal(manifest.mode, "edit");
assert.equal(manifest.entry, "index.html");
assert.deepEqual(manifest.match, ["your_mods/*/**.modpage.html"]);

const editor = read("editors/terraria_mod_page/locale.js") + "\n" + read("editors/terraria_mod_page/editor.js");
assert.ok(editor.includes('pagePath = typeof data.file?.path === "string"'));
assert.ok(editor.includes("`/page-annotated ${JSON.stringify(pagePath)}`"));
assert.ok(
  editor.includes("Feedback sent. The agent will review your changes."),
);

const prompt = read(".pi/prompts/page-annotated.md");
assert.ok(prompt.includes("controls.playerFeedback") && prompt.includes("pi-page-feedback"));
assert.ok(prompt.includes("Terraria mod page"));
assert.ok(prompt.includes("${1:-not supplied}"));
const feedbackSection = "Read feedback and revise";
assert.ok(prompt.includes(feedbackSection));
assert.ok(prompt.includes("`mod-page`"));

const pageSkill = read(".pi/skills/mod-page/SKILL.md");
assert.ok(pageSkill.includes(`## ${feedbackSection}`));
assert.ok(pageSkill.includes("exactly one candidate"));
assert.ok(pageSkill.includes("the proposal, mod, or explanation"));
assert.ok(pageSkill.includes("data:image/png;base64"));
assert.ok(pageSkill.includes("Terraria proposal pages"));
assert.ok(
  pageSkill.includes(
    "without a writable bound mod directory summarizes in text",
  ),
);

const index = read("editors/terraria_mod_page/index.html");
assert.ok(index.includes("<title>Terraria mod page</title>"));
assert.ok(
  read("editors/terraria_mod_page/editor.css").includes(
    "Terraria mod-page editor",
  ),
);
for (const text of [
  '<html lang="en">',
  ">Reload<",
  ">Send to agent<",
  ">Comment<",
  ">Replace<",
]) {
  assert.ok(
    index.includes(text),
    `editor index contains English control: ${text}`,
  );
}
for (const text of [
  'comments.length === 1 ? "comment" : "comments"',
  "Sending…",
  "Page reloaded",
  "Select text to add a comment",
]) {
  assert.ok(editor.includes(text), `editor contains English status: ${text}`);
}

// The editor's normal serializer must keep player text inside its JSON block.
const noop = () => {};
const feedbackApi = runInNewContext(editor + "\n;({ readBlock, withBlock, translate, cardLabel })", {
  document: {
    getElementById: () => ({ addEventListener: noop }),
    addEventListener: noop,
  },
  window: { addEventListener: noop },
  setTimeout,
});
const note = "Markup example: </script> and <b>";
const saved = feedbackApi.withBlock("<body></body>", [{ note }], { note });
assert.equal(feedbackApi.readBlock(saved).controls.note, note);
assert.equal(feedbackApi.readBlock(saved).comments[0].note, note);
assert.equal(feedbackApi.withBlock(saved, [], {}).trim(), "<body></body>");

// The desktop supplies the locale independently of the player's document.
const labels = feedbackApi;
assert.equal(labels.translate("Reload", "zh-CN"), "\u91cd\u65b0\u52a0\u8f7d");
assert.equal(labels.translate("Reload", "zh-TW"), "\u91cd\u65b0\u8f09\u5165");
assert.equal(labels.translate("Reload", "en-US"), "Reload");
assert.equal(labels.translate("Reload", "fr"), "Reload");
const pageChanged = "Page changed outside this editor. Click Reload to view it.";
const pageChangedWithEdits = `${pageChanged} Reloading will discard unsent changes.`;
const pageChangedZh = "\u9875\u9762\u5df2\u5728\u5916\u90e8\u4fee\u6539\uff0c\u70b9\u51fb\u91cd\u65b0\u52a0\u8f7d\u67e5\u770b\u3002";
assert.equal(labels.translate(pageChanged, "zh-CN"), pageChangedZh);
assert.equal(labels.translate(pageChangedWithEdits, "zh-CN"), `${pageChangedZh}\u91cd\u65b0\u52a0\u8f7d\u4f1a\u4e22\u5f03\u672a\u53d1\u9001\u7684\u4fee\u6539\u3002`);
for (const status of [
  pageChanged,
  pageChangedWithEdits,
  "Could not read the page. Click Reload to try again.",
  "Page reloaded. Unsent changes were discarded.",
]) {
  assert.equal(labels.translate(status, "en-US"), status);
  assert.notEqual(labels.translate(status, "zh-CN"), status);
  assert.notEqual(labels.translate(status, "zh-TW"), status);
}
assert.equal(labels.cardLabel("Inventory slot", "zh-CN"), "\u7269\u54c1\u680f\u69fd\u4f4d");
assert.equal(labels.cardLabel("Inventory slot", "zh-TW"), "\u7269\u54c1\u6b04\u69fd\u4f4d");
assert.equal(labels.cardLabel("Player's custom state", "zh-CN"), "Player's custom state");
const facts = "glow · 8 frames · 16 × 32 px · 2 px gap after each frame · 15 ticks per frame · 2 s per loop · World drop: animated";
assert.equal(labels.cardLabel(facts, "en-US"), facts);
assert.match(labels.cardLabel(facts, "zh-CN"), /8 \u5e27.*16 × 32.*15.*2.*\u52a8\u753b/);
assert.match(labels.cardLabel("Illustrative: 8 fps", "zh-TW"), /8 \u5e40/);

// Exercise the renderer's actual strings, including the fallbacks for missing textures.
const png = encodePng({ width: 1, height: 1, rgba: Buffer.alloc(4) });
const pair = { original: png, finished: png };
const scenes = { slot: pair, world: pair, left: pair, right: pair, clipped: true };
const sheet = { tryOn: png, views: [{ name: "inventory", strip: png, loop: png, timing: "6 ticks per frame at 60 ticks/s" }] };
for (const item of [null, ...["shown", "pending", "hidden"].map(held => ({ ...scenes, held }))]) {
  for (const original of [undefined, png]) {
    const html = renderArtCard("Player title", original, png, 2, sheet, item);
    for (const [, text] of html.matchAll(/<(?:th|p|h2|label)\b[^>]*>([^<]+)/g)) {
      if (/^\d/.test(text) && !text.includes("ticks")) continue;
      for (const locale of ["zh-CN", "zh-TW"]) {
        assert.notEqual(labels.cardLabel(text, locale), text, locale + " " + text);
      }
    }
  }
}
console.log("PASS: mod-page feedback, controls and art card localization");

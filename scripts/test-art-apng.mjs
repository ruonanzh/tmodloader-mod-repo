import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { generateArtwork, previewArtwork, processArtwork } from "../.pi/lib/art-commands.ts";
import { decodePng, encodeApng, encodePng } from "../.pi/lib/art-png.ts";
import { cropPixels, newImage, resizeNearest } from "../.pi/lib/static-art.ts";
import { loopApng } from "../.pi/lib/art-apng.ts";
import { arkPngResponse, useArkImageCredential } from "./fixtures/ark-image.mjs";

function fixture(t) {
  const cwd = realpathSync(mkdtempSync(join(tmpdir(), "art-apng-")));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const modPath = "your_mods/Star";
  const file = (name) => modPath + "/.preview/" + name;
  mkdirSync(join(cwd, file("")), { recursive: true });
  const ctx = {
    cwd,
    hasUI: true,
    ui: { confirm: async () => true },
    sessionManager: {
      getEntries: () => [{ type: "custom", customType: "mod", data: { modPath } }],
    },
  };
  const bytes = (path) => readFileSync(join(cwd, path));
  function check(result, count, ticks, gap = 2) {
    assert.ok(result.ok, result.code);
    assert.equal(result.animationPreview, result.card.replace(/\.modpage\.html$/, ".preview.apng"));
    const sheet = decodePng(bytes(result.output ?? result.path));
    const stride = sheet.height / count;
    const preview = bytes(result.animationPreview);
    const offset = preview.indexOf("fcTL") + 24;
    const delay = [preview.readUInt16BE(offset), preview.readUInt16BE(offset + 2)];
    assert.equal(delay[0] / delay[1], ticks / 60);
    const w = sheet.width, h = stride - gap;
    const scale = Math.ceil(256 / Math.min(w, h));
    const expected = encodeApng(Array.from({ length: count }, (_, i) => ({
      image: resizeNearest(cropPixels(sheet, [0, i * stride, w, h]), w * scale, h * scale),
      delay,
    })), true);
    assert.ok(preview.equals(expected), "All frames must match the enlarged finished pixels and timing");
  }
  return { ctx, file, bytes, check };
}

test("standalone APNG zoom targets the short side of one frame and respects the preview edge", () => {
  for (const [w, h, zoom] of [
    [84, 56, 5], [32, 32, 8], [160, 94, 3], [94, 160, 3],
    [256, 320, 1], [400, 300, 1], [500, 32, 3], [1000, 40, 1],
  ]) {
    const frame = newImage(w, h);
    frame.rgba.writeUInt32BE(0x8040207f, 0);
    const bytes = loopApng([frame, frame], 0.2);
    const shown = decodePng(bytes);
    assert.deepEqual([shown.width, shown.height], [w * zoom, h * zoom]);
    assert.ok(shown.rgba.equals(resizeNearest(frame, w * zoom, h * zoom).rgba));
  }
});

test("animated item generation and offline finishing export the finished loop with its own timing", async (t) => {
  const { ctx, file, check } = fixture(t);
  useArkImageCredential(t, ctx.cwd);
  const source = newImage(128, 128);
  source.rgba.fill(Buffer.from([108, 70, 40, 255]));
  source.rgba.fill(Buffer.from([192, 88, 50, 255]), 128 * 64 * 4);
  const post = t.mock.method(globalThis, "fetch", async () => arkPngResponse(encodePng(source)));
  const run = (p) => generateArtwork({ type: "animated_item", ...p }, ctx, { getSettings: () => ({}) });
  const ai = await run({ action: "generate", prompt: "Book", out: file("book.png") });
  check(ai, 4, 6);
  const finished = await run({ action: "finish", source: ai.raw, size: [24, 28], duration: 0.6, out: file("book.png") });
  check(finished, 4, 9);
  assert.notEqual(ai.animationPreview, finished.animationPreview);
  assert.equal(post.mock.callCount(), 1);
});

test("item loops use the published card name, preserve source files and stay outside src", async (t) => {
  const { ctx, file, bytes, check } = fixture(t);
  const icon = newImage(16, 16);
  icon.rgba.fill(Buffer.from([90, 120, 240, 255]));
  writeFileSync(join(ctx.cwd, file("item.png")), encodePng(icon));
  const source = "your_mods/Star/src/Star/Book.png";
  const item = await processArtwork({
    action: "animate", type: "item", animation: "glow", source: file("item.png"), out: source,
  }, ctx);
  check(item, 8, 15);
  assert.equal(item.animationPreview, file("Book.preview.apng"));
  const original = bytes(item.animationPreview);
  const options = { type: "animated_item", source, frames: 8, duration: 0.8 };
  const preview = await previewArtwork(options, ctx);
  check(preview, 8, 6);
  assert.notEqual(preview.animationPreview, item.animationPreview);
  assert.deepEqual(bytes(item.animationPreview), original);
  const recolor = await processArtwork({
    ...options, action: "recolor", mode: "hue", targetColor: "#FF1000", out: file("red.png"),
  }, ctx);
  check(recolor, 8, 6);
  assert.notDeepEqual(bytes(recolor.animationPreview), bytes(preview.animationPreview));
});

test("an APNG write failure leaves the item sheet and Art Card available", async (t) => {
  const { ctx, file, bytes } = fixture(t);
  const icon = newImage(12, 12);
  icon.rgba.fill(Buffer.from([16, 88, 56, 255]));
  writeFileSync(join(ctx.cwd, file("input.png")), encodePng(icon));
  mkdirSync(join(ctx.cwd, file("blocked.preview.apng")));
  const result = await processArtwork({
    type: "item", action: "animate", animation: "shine", source: file("input.png"), out: file("blocked.png"),
  }, ctx);
  assert.ok(result.ok && bytes(result.card).length && bytes(result.output).length);
  assert.equal(result.animationPreview, undefined);
  assert.match(result.notes?.join(" ") ?? "", /NOTE: .*APNG/);
});

test("video APNG follows the trimmed sheet, repeated frames and rounded timing, skipping a single pose", async (t) => {
  const { ctx, file, check } = fixture(t);
  const source = file("walk.mp4");
  copyFileSync(join(import.meta.dirname, "fixtures/battle-video.mp4"), join(ctx.cwd, source));
  const request = { type: "video", action: "animate", source, out: file("move.png"), duration: 0.81 };
  const video = await processArtwork({ ...request, frames: [95, 12, 12, 0] }, ctx);
  check(video, 4, 12, 0);
  const single = await processArtwork({ ...request, frames: [12] }, ctx);
  assert.ok(single.card);
  assert.equal(single.animationPreview, undefined);
});

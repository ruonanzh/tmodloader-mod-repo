import assert from "node:assert/strict";
import test from "node:test";
import * as context from "../.pi/lib/art-context.ts";
import { decodePng } from "../.pi/lib/art-png.ts";
import { newImage } from "../.pi/lib/static-art.ts";

const pixel = (image, x, y) => image.rgba.readUInt32BE((y * image.width + x) * 4);
const mark = (image, x, y, rgba) => image.rgba.writeUInt32BE(rgba, (y * image.width + x) * 4);
const red = 0xff0000ff,
  blue = 0x0000ffff;

test("image pairs can stack at native scale without changing the old preview defaults", () => {
  const a = newImage(1800, 20),
    b = newImage(1600, 24);
  mark(a, 1799, 19, red);
  mark(b, 1599, 23, blue);
  const old = context.imagePair(a, b);
  assert.ok(old.previewWidth <= 1600 && old.scale < 1);
  const pair = context.imagePair(a, b, true);
  assert.equal(pair.stacked, true);
  assert.equal(pair.scale, 1);
  const im = decodePng(pair.imagePreview);
  assert.equal(pixel(im, 1799, 19), red);
  assert.equal(pixel(im, 1699, im.height - 1), blue);
  assert.equal(context.imagePair(newImage(20, 1400), newImage(30, 1300), true).stacked, false);
  assert.equal(context.previewScale(2200, 40, context.imageEdge), 2000 / 2200);
  assert.equal(context.previewScale(2200, 40), 1600 / 2200);
});

test("the grid uses selected PNG pixels and keeps the edge limit with its labels", () => {
  const im = newImage(22, 24);
  mark(im, 10, 14, red);
  const { logicalGrid, scale, canvas } = context.coordinateGrid(im, 2);
  assert.deepEqual(logicalGrid, { columns: 11, rows: 12, block: 2 });
  assert.equal(scale, 12);
  assert.equal(pixel(canvas, 28 + 10 * scale + 1, 25 + 14 * scale + 1), red);
  assert.equal(pixel(im, 10, 14), red);
  const odd = context.coordinateGrid(newImage(4001, 9), 1);
  assert.equal(odd.logicalGrid.columns, 4001);
  assert.ok(odd.canvas.width <= 2000 && odd.scale < 1);
});

test("wrapped pairs keep every frame and both gap rows in source order", async () => {
  const { wrapSheet } = await import("../.pi/lib/art-wrap.ts");
  const a = newImage(22, 208),
    b = newImage(22, 208);
  const cells = Array.from({ length: 8 }, (_, i) => [0, i * 26, 22, 26]);
  for (let i = 0; i < cells.length; i++) {
    mark(a, 21, i * 26 + 25, red + i * 256);
    mark(b, 0, i * 26 + 24, blue + i * 256);
  }
  const { wrap, scale, imagePreview } = wrapSheet([a, b], cells);
  assert.equal(wrap.count, 8);
  assert.equal(wrap.unit, "frames");
  const image = decodePng(imagePreview);
  assert.ok(wrap.columns < wrap.count);
  for (let i = 0; i < cells.length; i++) {
    const x = (i % wrap.columns) * 22 * scale;
    const y = Math.floor(i / wrap.columns) * (52 * scale + 16);
    assert.equal(pixel(image, x + 21 * scale, y + 25 * scale), red + i * 256);
    assert.equal(pixel(image, x, y + 50 * scale + 4), blue + i * 256);
  }
  assert.equal(wrapSheet([a, newImage(22, 210)], cells), undefined);
  assert.equal(wrapSheet([a]), undefined);
});

test("a tall custom sheet can use more columns to preserve the native pixels", async () => {
  const { wrapSheet } = await import("../.pi/lib/art-wrap.ts");
  const im = newImage(300, 3000);
  const cells = Array.from({ length: 10 }, (_, i) => [0, 300 * i, 300, 300]);
  mark(im, 299, 2999, red);
  const result = wrapSheet([im], cells);
  assert.equal(result.scale, 1);
  assert.ok(Math.max(result.previewWidth, result.previewHeight) <= context.imageEdge);
  assert.ok(decodePng(result.imagePreview).rgba.includes(Buffer.from([255, 0, 0, 255])));
});

test("tML work benches and both chair directions wrap as complete styles", async () => {
  const { wrapSheet } = await import("../.pi/lib/art-wrap.ts");
  for (const [id, width, height, count, h] of [
    [18, 1584, 20, 44, 20],
    [15, 36, 1918, 48, 40],
  ]) {
    const im = newImage(width, height);
    mark(im, 0, 0, red);
    mark(im, width - 1, height - 1, blue);
    const { wrap, scale, imagePreview } = wrapSheet([im], undefined, "Images/Tiles_" + id);
    assert.equal(wrap.count, count);
    assert.equal(wrap.unit, "styles");
    const out = decodePng(imagePreview);
    assert.equal(pixel(out, 0, 0), red);
    const x = ((count - 1) % wrap.columns) * 36 + 35;
    const y = Math.floor((count - 1) / wrap.columns) * (h * scale + 12);
    assert.equal(pixel(out, x * scale, y + ((height - 1) % h) * scale), blue);
  }
  assert.equal(wrapSheet([newImage(36, 1800)], undefined, "Images/Tiles_15"), undefined);
  assert.equal(wrapSheet([newImage(36, 1918)], undefined, "Images/Tiles_9999"), undefined);
});

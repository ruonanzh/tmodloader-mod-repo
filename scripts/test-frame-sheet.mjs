import test from "node:test";
import assert from "node:assert/strict";
import * as video from "../.pi/lib/battle-video-decode.ts";
import { newImage } from "../.pi/lib/static-art.ts";

test("frame sheet labels are original zero-based indices including both endpoints", () => {
  assert.deepEqual(
    video.frameSheetIndices(97),
    [
      0, 4, 8, 13, 17, 21, 25, 29, 33, 38, 42, 46, 50, 54, 58, 63, 67, 71, 75,
      79, 83, 88, 92, 96,
    ],
  );
  for (const n of [1, 2, 9, 23, 24, 25, 96, 121]) {
    const indices = video.frameSheetIndices(n);
    assert.equal(indices.length, Math.min(n, 24));
    assert.equal(indices[0], 0);
    assert.equal(indices.at(-1), n - 1);
    assert.equal(new Set(indices).size, indices.length);
  }
});

test("one preview crop includes movement on frames between samples", () => {
  const frames = Array.from({ length: 97 }, (_, i) => {
    const f = newImage(96, 56);
    f.rgba.fill(Buffer.from([252, 2, 250, 255]));
    f.rgba.writeUInt32BE(0x0066ffff, (28 * 96 + 40) * 4);
    if (i === 57) f.rgba.writeUInt32BE(0x0055ffff, (8 * 96 + 70) * 4);
    return f;
  });
  const [x, y, w, h] = video.frameSheetCrop(frames, 960, 560);
  assert.ok(x > 0 && y > 0 && w < 960 && h < 560);
  assert.ok(x <= 400 && y <= 80 && x + w >= 710 && y + h >= 290);
  // An empty or inconsistent background must not force a crop.
  frames[0].rgba.fill(0);
  assert.deepEqual(video.frameSheetCrop(frames, 960, 560), [0, 0, 960, 560]);
  assert.deepEqual(
    video.frameSheetCrop([frames[0]], 960, 560),
    [0, 0, 960, 560],
  );
});

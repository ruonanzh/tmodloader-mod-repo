import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { decodePng } from "../.pi/lib/art-png.ts";
import { renderPreview } from "../tools/world/preview.ts";

const mapPixels = Buffer.from([14, 70, 135, 255, 22, 96, 54, 255]);
const spawnPixel = Buffer.from([252, 204, 64, 255]);
const map = { width: 2, height: 1, tilesPerPixel: 3 };
const spawn = { width: 1, height: 1, tilesPerPixel: 1, originX: 42, originY: 30 };

function fixture(t, survey, spawnPixels) {
  const dir = mkdtempSync(join(tmpdir(), "world-preview-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "survey.json"), JSON.stringify(survey));
  writeFileSync(join(dir, "map.rgba"), mapPixels);
  if (spawnPixels) writeFileSync(join(dir, "spawn.rgba"), spawnPixels);
  return dir;
}

test("encode the whole map and spawn crop without altering RGBA pixels", (t) => {
  const dir = fixture(t, { preview: map, spawnPreview: spawn }, spawnPixel);
  renderPreview(dir);
  for (const [name, size, pixels] of [["map", map, mapPixels], ["spawn", spawn, spawnPixel]]) {
    const image = decodePng(readFileSync(join(dir, name + ".png")));
    assert.deepEqual([image.width, image.height], [size.width, size.height]);
    assert.deepEqual(image.rgba, pixels);
    assert.equal(existsSync(join(dir, name + ".rgba")), false);
  }
});

test("encode a whole map when a spawn crop was omitted", (t) => {
  const dir = fixture(t, { preview: map });
  renderPreview(dir);
  assert.equal(existsSync(join(dir, "map.png")), true);
  assert.equal(existsSync(join(dir, "spawn.png")), false);
});

test("keep staging files when a crop has truncated pixel data", (t) => {
  const dir = fixture(t, { preview: map, spawnPreview: spawn }, spawnPixel.subarray(0, 3));
  assert.throws(() => renderPreview(dir), /spawn.*RGBA/i);
  assert.equal(existsSync(join(dir, "map.rgba")), true);
  assert.equal(existsSync(join(dir, "spawn.rgba")), true);
  assert.equal(existsSync(join(dir, "map.png")), false);
});

test("reject non-integer dimensions before encoding", (t) => {
  const dir = fixture(t, { preview: { ...map, height: 1.5 } });
  assert.throws(() => renderPreview(dir), /map.*dimensions/i);
  assert.equal(existsSync(join(dir, "map.rgba")), true);
});

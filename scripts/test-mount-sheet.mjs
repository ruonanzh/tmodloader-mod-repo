import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { decodePng, encodePng } from "../.pi/lib/art-png.ts";

test("mount example preserves frames, adds two transparent rows per cell and keeps previous output", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "mount sheet "));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const input = join(dir, "input.png"),
    out = join(dir, "result.png");
  const width = 4,
    height = 6,
    row = width * 4;
  const rgba = Buffer.from(
    Array.from({ length: height * row }, (_, i) => i + 1),
  );
  const png = encodePng({ width, height, rgba });
  writeFileSync(input, png);
  const run = (count) =>
    spawnSync(
      process.execPath,
      ["tools/art-card/examples/mount-sheet.mjs", input, String(count), out],
      { encoding: "utf8" },
    );
  const result = run(3);
  assert.equal(result.status, 0, result.stderr);
  const saved = readFileSync(out);
  const sheet = decodePng(saved);
  assert.deepEqual([sheet.width, sheet.height], [width, 12]);
  for (let i = 0; i < 3; i++) {
    const start = i * 4 * row;
    assert.deepEqual(
      sheet.rgba.subarray(start, start + 2 * row),
      rgba.subarray(i * 2 * row, (i + 1) * 2 * row),
    );
    assert.deepEqual(
      sheet.rgba.subarray(start + 2 * row, start + 4 * row),
      Buffer.alloc(2 * row),
    );
  }
  assert.notEqual(run(2).status, 0);
  assert.deepEqual(readFileSync(out), saved);
  assert.deepEqual(readFileSync(input), png);
  rmSync(out);
  for (const count of [0, 4, 1.5]) {
    assert.notEqual(run(count).status, 0);
    assert.equal(existsSync(out), false);
  }
});

test("Bunny example selects the full sheet and a rider offset per frame", () => {
  const text = readFileSync(
    new URL("../.pi/skills/mount/SKILL.md", import.meta.url),
    "utf8",
  );
  const code = [...text.matchAll(/```csharp\s+([\s\S]*?)```/g)]
    .map((match) => match[1])
    .find((block) => block.includes("MountData.totalFrames"));
  const value = (field) =>
    Number(
      code.match(new RegExp("MountData\\." + field + "\\s*=\\s*(\\d+)"))?.[1],
    );
  assert.equal(value("textureWidth"), 62);
  assert.equal(value("textureHeight"), 434);
  assert.equal(value("textureHeight") / value("totalFrames") - 2, 60);
  const offsets = code.match(/playerYOffsets\s*=[^{]*\{([^}]+)\}/)[1];
  assert.equal(offsets.split(",").length, value("totalFrames"));
});

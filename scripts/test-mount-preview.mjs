import test from "node:test";
import assert from "node:assert/strict";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { decodePng, encodePng } from "../.pi/lib/art-png.ts";
import { newImage } from "../.pi/lib/static-art.ts";
import register from "../.pi/extensions/preview-2d-asset.ts";
import * as preview from "../tools/player/try-on.mjs";

function sheet(color, rows = 2) {
  const im = newImage(40, 58 * rows);
  for (let i = 0; i < rows; i++) {
    im.rgba.writeUInt32BE(color + i * 256, 4 * ((58 * i + 18) * 40 + 19));
    im.rgba.writeUInt32BE(0xfedcbaff, 4 * ((58 * i + 56) * 40));
  }
  return im;
}
const pixel = (im, x, y) => im.rgba.readUInt32BE(4 * (y * im.width + x));

test("mount preview crops gaps, applies per-frame rider offsets and respects front/back order", async () => {
  const read = (name) => {
    const im = newImage(40, 1120);
    const row = name === "Player_0_0" ? 3 : name === "Player_0_11" ? 6 : -1;
    if (row >= 0)
      im.rgba.writeUInt32BE(
        0xffffffff,
        4 * ((56 * row + 24 + (row === 6 ? 10 : 0)) * 40 + 20),
      );
    return im;
  };
  const parts = { back: sheet(0xff0000ff), backExtra: sheet(0xaa0000ff) };
  const opts = { frames: 2, heightBoost: 16, playerYOffsets: [8, 14] };
  const result = await preview.mountPreview(parts, read, opts);
  const strip = decodePng(result.strip);
  const { width, height } = decodePng(result.bare);
  const rider = (i) => {
    const pts = [];
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        if (pixel(strip, i * width + x, y + 2 * height)) pts.push([x, y]);
      }
    return pts;
  };
  const first = rider(0),
    second = rider(1);
  assert.equal(first.length, 2);
  assert.equal(second.length, 3);
  assert.equal(first[0][1] - second[0][1], 6);
  const [x, y] = first[0];
  assert.equal(pixel(strip, x, 2 * height + y), 0xe99361ff);
  const front = await preview.mountPreview(
    { ...parts, front: sheet(0x112233ff), frontExtra: sheet(0x334455ff) },
    read,
    opts,
  );
  assert.equal(pixel(decodePng(front.strip), x, 2 * height + y), 0x334455ff);
  assert.equal(pixel(strip, width + x, 2 * height + y), 0xaa0001ff);
});

test(
  "mount tool returns ordered images with their zoom levels and a playable card without replacing source files",
  { skip: process.env.TERRARIA_ASSET_LIVE !== "1" },
  async (t) => {
    let tool;
    register({
      registerTool(value) {
        tool = value;
      },
    });
    const cwd = realpathSync(mkdtempSync(join(tmpdir(), "mount-test-")));
    t.after(() => rmSync(cwd, { recursive: true, force: true }));
    symlinkSync(join(process.cwd(), "tools"), join(cwd, "tools"), "junction");
    copyFileSync(
      ".gamer-agent.local.json",
      join(cwd, ".gamer-agent.local.json"),
    );
    const modPath = "your_mods/Ride";
    mkdirSync(join(cwd, modPath), { recursive: true });
    const ctx = {
      cwd,
      sessionManager: {
        getEntries: () => [
          { type: "custom", customType: "mod", data: { modPath } },
        ],
      },
    };
    const source = {
      back: modPath + "/bee.png",
      backExtra: modPath + "/wing.png",
    };
    for (const [i, file] of Object.values(source).entries())
      writeFileSync(
        join(cwd, file),
        encodePng(sheet(i ? 0x440000ff : 0xff0000ff)),
      );
    const run = (input) =>
      tool.execute(
        "ride",
        { type: "mount", source, frames: 2, ...input },
        undefined,
        undefined,
        ctx,
      );
    const reply = await run({
      actions: { Flight: [1, 0], Idle: [0] },
      playerYOffsets: 16,
    });
    assert.deepEqual(
      reply.content.map((c) => c.type),
      ["text", "image", "text", "image", "text"],
    );
    assert.match(reply.content[0].text, /Image 1/);
    assert.match(reply.content[2].text, /Image 2/);
    const text = reply.content
      .filter((c) => c.type === "text")
      .map((c) => c.text)
      .join("\n");
    assert.match(
      text,
      /first frame.*flight.*Image 1.*5×.*bee.png.*wing.png.*Image 2.*3×.*Mounted character PNG.*Mount Art Card/is,
    );
    const [layers, pair] = reply.content
      .filter((c) => c.type === "image")
      .map((c) => decodePng(Buffer.from(c.data, "base64")));
    assert.deepEqual([layers.width, layers.height], [400, 280]);
    assert.equal(pixel(layers, 95, 90), 0xff0001ff);
    assert.equal(pixel(layers, 295, 90), 0x440001ff);
    const html = readFileSync(join(cwd, reply.details.card), "utf8");
    assert.match(html, /Flight/);
    assert.match(html, /Unmounted/);
    assert.match(html, /BackExtra/);
    assert.match(html, /name="pause"/);
    assert.deepEqual([pair.width, pair.height], [672, 303]);
    assert.match(reply.details.character, /bee\.mounted\.png$/);
    const character = decodePng(
      readFileSync(join(cwd, reply.details.character)),
    );
    assert.deepEqual(
      [character.width, character.height],
      [pair.width / 2, pair.height],
    );
    const stride = character.width * 4;
    for (let y = 0; y < character.height; y++)
      assert.deepEqual(
        character.rgba.subarray(y * stride, (y + 1) * stride),
        pair.rgba.subarray((2 * y + 1) * stride, (2 * y + 2) * stride),
      );
    const next = await run({ source: { front: source.back } });
    assert.equal(next.details.ok, true);
    assert.notEqual(next.details.card, reply.details.card);
    assert.deepEqual(
      readFileSync(join(cwd, source.back)),
      encodePng(sheet(0xff0000ff)),
    );
    await assert.rejects(run({ actions: { Flight: [2] } }), /INVALID_PREVIEW/);
  },
);

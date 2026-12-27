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
import { encodePng, decodePng } from "../.pi/lib/art-png.ts";
import { newImage } from "../.pi/lib/static-art.ts";
import register from "../.pi/extensions/process-2d-asset.ts";

let tool;
register({
  registerTool(t) {
    tool = t;
  },
});
const render = (cwd, source, action = "preview", out) =>
  tool.execute(
    "wear",
    { type: "wearable", action, source, out },
    undefined,
    undefined,
    {
      cwd,
      sessionManager: {
        getEntries: () => [
          {
            type: "custom",
            customType: "mod",
            data: { modPath: "your_mods/Test" },
          },
        ],
      },
    },
  );

test("try-on uses body layer order, hides covered pixels, and mirrors the equipped result", async () => {
  const { tryOn } = await import("../tools/player/try-on.mjs");
  const dot = (w, h, x, y, color) => {
    const im = newImage(w, h);
    im.rgba.writeUInt32BE(color, (y * w + x) * 4);
    return im;
  };
  const base = dot(40, 56, 16, 20, 0xffffffff);
  const read = async (name) =>
    name === "Player_0_0" ? base : newImage(360, 224);
  const back = dot(40, 56, 16, 20, 0xff0000ff);
  back.rgba.writeUInt32BE(0x00ff00ff, (20 * 40 + 3) * 4);
  const head = dot(40, 56, 16, 20, 0x0000ffff);
  const { bare, frames } = await tryOn({ head, back }, read);
  const pixel = (im, x, y) => im.rgba.readUInt32BE((im.width * y + x) * 4);
  const [right, left] = frames[0];
  const x = (bare.width - 40) / 2,
    y = (bare.height - 56) / 2;
  assert.notEqual(pixel(bare, x + 16, y + 20), 0);
  assert.equal(pixel(right, x + 16, y + 20), 0x0000ffff);
  assert.equal(pixel(right, x + 3, y + 20), 0x00ff00ff);
  assert.equal(pixel(left, left.width - 1 - x - 3, y + 20), 0x00ff00ff);
  const wings = newImage(86, 248);
  for (let i = 0; i < 4; i++)
    wings.rgba.writeUInt32BE(0xffff00ff, 4 * ((i * 62 + 28) * 86 + 20 + i));
  const wingViews = await tryOn({ wings }, read);
  assert.equal(wingViews.frames.length, 4);
  assert.equal(
    new Set(wingViews.frames.map(([img]) => img.rgba.toString("base64"))).size,
    4,
  );
});

test(
  "wearable preview links the input PNGs, returns a single inline image and retains earlier cards",
  { skip: process.env.TERRARIA_ASSET_LIVE !== "1" },
  async (t) => {
    const cwd = realpathSync(mkdtempSync(join(tmpdir(), "wearable test ")));
    t.after(() => rmSync(cwd, { recursive: true, force: true }));
    for (const dir of ["tools", ".pi", "docs"])
      symlinkSync(join(process.cwd(), dir), join(cwd, dir), "junction");
    copyFileSync(
      ".gamer-agent.local.json",
      join(cwd, ".gamer-agent.local.json"),
    );
    const dir = "your_mods/Test/.preview";
    mkdirSync(join(cwd, dir), { recursive: true });
    const source = {};
    for (const [slot, w, h] of [
      ["head", 40, 1118],
      ["body", 360, 224],
      ["legs", 40, 1120],
      ["back", 40, 1120],
      ["wings", 86, 248],
    ]) {
      const image = newImage(w, h);
      image.rgba.writeUInt32BE(0x883377ff, 4 * (16 * w + 14));
      if (slot === "legs") {
        for (const offset of [1, w, w + 1])
          image.rgba.writeUInt32BE(0x883377ff, 4 * (16 * w + 14 + offset));
      }
      source[slot] = dir + "/" + slot + " v1.png";
      writeFileSync(join(cwd, source[slot]), encodePng(image));
    }
    const first = await render(cwd, { head: source.head });
    assert.match(first.content[0].text, /PASS\nOffline try-on preview\./);
    assert.match(first.content[0].text, /\[Finished PNG\].*head%20v1.png/);
    const html = readFileSync(join(cwd, first.details.card), "utf8");
    const all = await render(cwd, source);
    assert.equal(all.content.length, 2);
    assert.equal(all.content[1].type, "image");
    const strip = decodePng(Buffer.from(all.content[1].data, "base64"));
    assert.ok(strip.width > strip.height * 2);
    assert.notEqual(all.details.card, first.details.card);
    assert.equal(readFileSync(join(cwd, first.details.card), "utf8"), html);
    const card = readFileSync(join(cwd, all.details.card), "utf8");
    assert.equal((card.match(/download=/g) || []).length, 5);
    assert.match(card, /86 × 248/);
    assert.match(all.content[0].text, /\[Wings PNG\]/);
    assert.match(all.content[0].text, /\[Body PNG\]/);
    assert.match(all.content[0].text, /WARN: .*head v1\.png.*pixelate/);
    assert.match(all.content[0].text, /WARN: .*wings v1\.png/);
    assert.doesNotMatch(all.content[0].text, /WARN: .*legs v1\.png/);
    const cache = ".preview/terraria-assets-v1";
    mkdirSync(join(cwd, cache), { recursive: true });
    const back = cache + "/Acc_Back_9_HivePack_0d67e42f.png";
    copyFileSync(join(cwd, source.back), join(cwd, back));
    const original = await render(cwd, { back }, "preview", dir + "/try.png");
    assert.equal(original.details.path, back);
    assert.ok(original.details.card.startsWith(dir + "/"));
    assert.doesNotMatch(original.content[0].text, /OUTPUT_CONFLICT/);
    await assert.rejects(render(cwd, { back: cache + "/arbitrary.png" }));
    await assert.rejects(render(cwd, { head: "your_mods/Other/hat.png" }));
    await assert.rejects(render(cwd, {}));
    await assert.rejects(render(cwd, source, "recolor"));
  },
);

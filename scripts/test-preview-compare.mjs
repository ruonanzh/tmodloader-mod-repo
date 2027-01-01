import assert from "node:assert/strict";
import test from "node:test";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import register from "../.pi/extensions/preview-2d-asset.ts";
import { decodePng, encodePng } from "../.pi/lib/art-png.ts";

function setup(t, width = 52, height = 52) {
  const cwd = mkdtempSync(join(tmpdir(), "compare-png-"));
  t.after(() => rmSync(cwd, { force: true, recursive: true }));
  const cache = join(cwd, ".preview", "terraria-assets-v1"),
    modPath = "your_mods/Example";
  mkdirSync(cache, { recursive: true });
  mkdirSync(join(cwd, "tools"));
  mkdirSync(join(cwd, modPath, "pack/Content/Images"), { recursive: true });
  const png = (w, h, color) =>
    encodePng({
      width: w,
      height: h,
      rgba: Buffer.alloc(w * h * 4, Buffer.from(color)),
    });
  const compareKey = "Images/Inventory_Back";
  writeFileSync(
    join(cache, "Inventory_Back_12345678.png"),
    png(width, height, [63, 65, 151, 255]),
  );
  writeFileSync(
    join(cwd, "tools/find-game-asset-worker.ts"),
    `
    import { parentPort, workerData } from "node:worker_threads";
    import { join } from "node:path";
    const { cwd, params } = workerData;
    if (params.action !== "extract" || params.source !== "vanilla") throw Error("unexpected request");
    parentPort.postMessage(params.key === "Images/Inventory_Back"
      ? {item:{png:join(cwd,".preview/terraria-assets-v1/Inventory_Back_12345678.png")}} : {});
  `,
  );
  let tool;
  register({
    registerTool(t) {
      tool = t;
    },
  });
  const run = (p, bound = true, signal) =>
    tool.execute("test", { type: "image", ...p }, signal, undefined, {
      cwd,
      sessionManager: {
        getEntries: () =>
          bound
            ? [{ type: "custom", customType: "mod", data: { modPath } }]
            : [],
      },
    });
  function input(w, h, source = modPath + "/draft.png") {
    const bytes = png(w, h, [123, 231, 190, 255]);
    writeFileSync(join(cwd, source), bytes);
    return { source, bytes };
  }
  return { run, tool, cwd, input, compareKey, modPath };
}
function view(result) {
  assert.deepEqual(
    result.content.map((c) => c.type),
    ["text", "image"],
  );
  assert.equal(result.details.card, undefined);
  return decodePng(Buffer.from(result.content[1].data, "base64"));
}
const px = (image, x, y) => image.rgba.readUInt32BE(4 * (image.width * y + x));

test("compareKey returns one labeled pair at a common scale without saving the pair", async (t) => {
  const { run, input, compareKey, cwd, modPath } = setup(t);
  const { source, bytes } = input(52, 52);
  const out = modPath + "/copy.png";
  const result = await run({ source, compareKey, out });
  const image = view(result);
  assert.deepEqual([image.width, image.height], [528, 260]);
  assert.equal(px(image, 0, 0), 0x3f4197ff);
  assert.equal(px(image, 263, 2), 0);
  assert.equal(px(image, 527, 259), 0x7be7beff);
  assert.match(
    result.content[0].text,
    /Left: Comparison texture \(Images\/Inventory_Back\).*Right: your_mods\/Example\/draft.png.*Comparison size: 52 × 52 px.*Input size: 52 × 52 px.*5×.*Input pixel grid: Consistent 2 × 2/s,
  );
  assert.doesNotMatch(
    result.content[0].text,
    /Color changes|Changed pixels|Art Card/,
  );
  assert.deepEqual(readFileSync(join(cwd, out)), bytes);
  assert.deepEqual(readFileSync(join(cwd, source)), bytes);
});

test("different dimensions stay proportional, even for a local attachment without a project", async (t) => {
  const { run, input, cwd, compareKey } = setup(t);
  const { source } = input(22, 26, "attached image.png");
  const result = await run({ source: join(cwd, source), compareKey }, false);
  const im = view(result);
  assert.deepEqual([im.width, im.height], [378, 260]);
  assert.equal(px(im, 268, 64), 0);
  assert.equal(px(im, 268, 65), 0x7be7beff);
  assert.equal(px(im, 377, 194), 0x7be7beff);
  assert.equal(px(im, 377, 195), 0);
  assert.match(result.content[0].text, /52 × 52.*22 × 26.*5×/s);
});

test("long sheets share a bounded preview and keep the last row", async (t) => {
  const { run, input, compareKey } = setup(t, 200, 3200);
  const { source } = input(800, 400);
  const result = await run({ source, compareKey });
  const im = view(result);
  assert.equal(im.height, 2000);
  assert.equal(px(im, 0, 1999), 0x3f4197ff);
  assert.equal(px(im, im.width - 1, 1000), 0x7be7beff);
  assert.match(result.content[0].text, /63%/);
});

test("no comparison or missing comparison leaves the input preview usable", async (t) => {
  const { run, tool, input, compareKey } = setup(t);
  const { source } = input(52, 52);
  const plain = await run({ source });
  assert.equal(view(plain).width, 260);
  const unavailable = await run({ source, compareKey: "Images/Missing" });
  assert.deepEqual(unavailable.content[1], plain.content[1]);
  assert.match(
    unavailable.content[0].text,
    /^PASS.*NOTE: .*unavailable.*input PNG only/s,
  );
  assert.match(plain.content[0].text, /Input size: 52 × 52 px/);
  assert.doesNotMatch(plain.content[0].text, /Left:|NOTE:/);
  assert.ok((tool.parameters.properties ?? tool.parameters).compareKey);
  await assert.rejects(run({ source, compareKey }, true, AbortSignal.abort()), {
    name: "AbortError",
  });
});

test("a tML project only compares textures when explicitly requested", async (t) => {
  const { run, input, modPath } = setup(t);
  const { source } = input(
    52,
    52,
    modPath + "/pack/Content/Images/Inventory_Back.png",
  );
  const solo = await run({ source });
  assert.equal(view(solo).width, 260);
  assert.doesNotMatch(solo.content[0].text, /Left:|NOTE:/);
});

function withLayout(t) {
  const s = setup(t, 12, 100);
  const dir = join(s.cwd, "docs/game-data");
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, "asset-frames.tsv"),
    "key\tx\ty\twidth\theight\tframeCount\tframeWidth\tframeHeight\tstrideY\n" +
      s.compareKey +
      "\t0\t10\t12\t8\t10\t12\t8\t10\n",
  );
  const original = join(s.cwd, ".preview/terraria-assets-v1/Inventory_Back_12345678.png");
  return { ...s, original, key: s.compareKey };
}

test("image key samples by stride, grid and out keep the original PNG intact", async (t) => {
  const { run, input, cwd, key, modPath } = withLayout(t);
  const { source, bytes } = input(12, 100);
  const out = modPath + "/kept.png";
  const result = await run({ source, key, frame: 2, grid: true, out });
  assert.deepEqual(result.details.rect, [0, 20, 12, 8]);
  assert.match(result.content[0].text, /Frame index: 2.*6 columns × 4 rows.*2 × 2 PNG pixels/s);
  assert.deepEqual(readFileSync(join(cwd, out)), bytes);
  assert.ok(view(result).width <= 2000);
  const paired = await run({ source, key, frame: 0, compareKey: key });
  assert.deepEqual(paired.details.rect, [0, 0, 12, 8]);
  assert.equal(px(view(paired), 0, 0), 0x3f4197ff);
  assert.match(paired.content[0].text, /Left:.*Right:/s);
  const full = await run({ source, key });
  assert.equal(full.details.wrap.count, 10);
  assert.match(full.content[0].text, /10 frames.*original PNG for coordinates/s);
  assert.doesNotMatch(full.content[0].text, /Comparison texture/);
});

test("custom frames override the key and compareKey alone never sets layout", async (t) => {
  const { run, input, key } = withLayout(t);
  const { source } = input(12, 100);
  const custom = await run({ source, key, frames: 5, frame: 4 });
  assert.deepEqual(custom.details.rect, [0, 80, 12, 20]);
  await assert.rejects(run({ source, compareKey: key, frame: 2 }), /FRAME_LAYOUT_REQUIRED/);
  await assert.rejects(run({ source, frames: 7, frame: 0 }), /INVALID_FRAME_COUNT/);
  await assert.rejects(run({ source, frames: 10, frame: 10 }), /INVALID_FRAME/);
  const different = input(26, 72);
  const preview = await run({ source: different.source, compareKey: key, frames: 4, frame: 1 });
  assert.deepEqual(preview.details.rect, [0, 18, 26, 18]);
  assert.match(preview.content[0].text, /comparison frame is unavailable/);
  const whole = await run({ source: different.source, key });
  assert.match(whole.content[0].text, /layout does not match/i);
});

test("the original grid only excuses mixed pixels in the same sampled frame", async (t) => {
  const { run, input, cwd, key, original } = withLayout(t);
  const { source, bytes } = input(12, 100);
  const im = decodePng(bytes);
  im.rgba[4] = 0;
  writeFileSync(original, encodePng(im));
  im.rgba[8 * 12 * 4 + 4] = 17; // gap, never sampled
  writeFileSync(join(cwd, source), encodePng(im));
  const neutral = await run({ source, key });
  assert.match(neutral.content[0].text, /NOTE: The original/);
  assert.doesNotMatch(neutral.content[0].text, /WARN|Consistent 2/);
  const standalone = await run({ source });
  assert.match(standalone.content[0].text, /^WARN:.*pixelate/s);
  im.rgba[10 * 12 * 4 + 4] = 0;
  writeFileSync(join(cwd, source), encodePng(im));
  const mixed = await run({ source, key });
  assert.match(mixed.content[0].text, /^WARN:.*original uses a 2 × 2 grid/s);
  assert.doesNotMatch(mixed.content[0].text, /PASS|Consistent 2/);
  assert.equal(mixed.content[0].text.match(/WARN:/g).length, 1);
  const clean = await run({ source, key, frame: 2 });
  assert.doesNotMatch(clean.content[0].text, /WARN/);
  const grid = await run({ source, key, grid: true, frame: 0 });
  assert.match(grid.content[0].text, /12 columns × 8 rows/);
});

test("an unbound PNG can be inspected as a custom sheet without saving", async (t) => {
  const { run, cwd, input } = setup(t);
  const { source } = input(12, 48, "local.png");
  const file = join(cwd, source);
  const a = await run({ source: file, frames: 4, frame: 2 }, false);
  assert.deepEqual(a.details.rect, [0, 24, 12, 12]);
  assert.equal(view(a).width, 264);
  assert.equal(
    (await run({ source: file, frames: 4, frame: 2, out: "your_mods/Example/saved.png" }, false)).details
      .code,
    "NO_BOUND_MOD",
  );
});

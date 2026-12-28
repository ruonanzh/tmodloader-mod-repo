import assert from "node:assert/strict";
import test from "node:test";
import { newImage } from "../.pi/lib/static-art.ts";
import {
  mkdtempSync,
  rmSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  realpathSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { generateGrass, grassViews } from "../.pi/lib/block-art.ts";
import { decodePng, encodePng } from "../.pi/lib/art-png.ts";
import { loadGrass, grassReference, grassSheet } from "../.pi/lib/grass-art.ts";

const at = (a, x, y) => a.rgba.readUInt32BE(4 * (y * a.width + x));
const set = (a, x, y, c) => a.rgba.writeUInt32BE(c, 4 * (y * a.width + x));
test("grass reference joins four exposed frames with air above and dirt below", () => {
  const base = newImage(288, 396),
    dirt = newImage(288, 270);
  for (let i = 1; i <= 3; i++) {
    set(base, 18 * i, 0, i * 256 + 255);
    set(dirt, 18 * i, 18, i * 65536 + 255);
  }
  const r = decodePng(grassReference(base, dirt));
  assert.deepEqual([r.width, r.height], [64, 32]);
  for (const [k, i] of [1, 2, 3, 2].entries()) {
    assert.equal(at(r, k * 16, 7), 0);
    assert.equal(at(r, k * 16, 8), i * 256 + 255);
    assert.equal(at(r, k * 16, 24), i * 65536 + 255);
  }
});
test("grass uses the median exposed edge, repeats the material and preserves soil and alpha", async () => {
  const a = newImage(288, 396),
    m = newImage(96, 48);
  set(a, 0, 0, 0x03200bff);
  set(a, 2, 0, 0x1cd85eff);
  set(a, 4, 0, 0x976b4bff);
  for (let i = 0; i < 96; i++) {
    set(m, i, 1, 0xffffff20);
    set(m, i, 3, i < 48 ? 0x331122ff : 0x551144ff);
    for (let j = 18; j < 26; j++) set(m, i, j, i * 65536 + 255);
  }
  const b = await grassSheet(a, m);
  assert.deepEqual([b.width, b.height], [1152, 1584]);
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 4; x++) {
      assert.equal(at(b, x * 288, y * 396), 0x441133ff);
      assert.equal(
        at(b, x * 288 + 2, y * 396),
        (((8 * x + 14) % 32) + 16) * 65536 + 255,
      );
      assert.equal(at(b, x * 288 + 4, y * 396), 0x976b4bff);
      assert.equal(at(b, x * 288 + 7, y * 396), 0);
    }
});

test("grass card reads the 396-pixel pages and keeps air clear on the arch", async () => {
  const sheet = newImage(1152, 1584);
  sheet.rgba.fill(Buffer.from([24, 64, 32, 255]));
  set(sheet, 288 + 3 * 18, 396, 0x123456ff);
  const views = grassViews(sheet);
  const arch = decodePng(views.shapes);
  assert.equal(at(arch, 6 * 16, 2 * 16), 0);
  assert.equal(at(arch, 6 * 16, 0), 0x184020ff);
  assert.equal(at(decodePng(views.surface), 16, 16), 0x123456ff);
});

test("grass publishes the full sheet, an isolated tile icon and a terrain card", async (t) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "grass-"))),
    mod = join(root, "your_mods", "Lab");
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(mod, ".preview"), { recursive: true });
  const base = newImage(288, 396),
    raw = newImage(96, 48);
  set(base, 162, 54, 0x03200bff);
  set(raw, 0, 0, 0x234567ff);
  const result = await generateGrass(
    root,
    mod,
    join(mod, ".preview", "grass.png"),
    encodePng(base),
    encodePng(raw),
  );
  const file = (p) => readFileSync(join(root, p));
  const item = decodePng(file(result.item));
  assert.equal(at(item, 0, 0), 0x234567ff);
  assert.equal(item.width, 16);
  assert.equal(decodePng(file(result.path)).height, 1584);
  assert.match(file(result.card).toString(), /Continuous surface/);
});

test("grass extracts vanilla grass and dirt from the workspace", async (t) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "grass-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  grassAssets(root);
  await checkGrassAssets(root);
});

function grassAssets(root) {
  const cache = join(root, ".preview", "terraria-assets-v1");
  mkdirSync(cache, { recursive: true });
  mkdirSync(join(root, "tools"));
  for (const id of [0, 2]) {
    const img = newImage(288, id === 2 ? 1980 : 270);
    set(img, 18, id === 2 ? 0 : 18, id === 2 ? 0x1cd85eff : 0x976b4bff);
    writeFileSync(join(cache, "Tiles_" + id + "_12345678.png"), encodePng(img));
  }
  writeFileSync(
    join(root, "tools/find-game-asset-worker.ts"),
    `
   import {workerData,parentPort} from "node:worker_threads";
   const p=workerData.params;
   parentPort.postMessage(p.action==="extract" && p.source==="vanilla" ? {item:{png:".preview/terraria-assets-v1/"+p.key.split("/")[1]+"_12345678.png"}} : {});
 `,
  );
}
async function checkGrassAssets(root) {
  const { source, sample } = await loadGrass(
    root,
    join(root, "your_mods", "Lab"),
  );
  assert.equal(decodePng(source).height, 396);
  const strip = decodePng(sample);
  assert.equal(at(strip, 0, 8), 0x1cd85eff);
  assert.equal(at(strip, 0, 24), 0x976b4bff);
}

test("grass generates with a built-in strip, finishes saved jobs offline and previews the sheet", async (t) => {
  const { arkPngResponse, useArkImageCredential } =
    await import("./fixtures/ark-image.mjs");
  const root = realpathSync(mkdtempSync(join(tmpdir(), "grass-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const mod = "your_mods/Lab";
  const dir = mod + "/.preview/";
  mkdirSync(join(root, dir), { recursive: true });
  grassAssets(root);
  useArkImageCredential(t, root);
  const ctx = {
    cwd: root,
    hasUI: true,
    ui: { confirm: async () => true },
    sessionManager: {
      getEntries: () => [
        { type: "custom", customType: "mod", data: { modPath: mod } },
      ],
    },
  };
  async function tool(name) {
    let registered;
    (await import("../.pi/extensions/" + name + "-2d-asset.ts")).default({
      registerTool: (v) => (registered = v),
      getSettings: () => ({}),
    });
    return (params) =>
      registered.execute("test", params, undefined, undefined, ctx);
  }
  const gen = await tool("generate"),
    previewArt = await tool("preview");
  const raw = newImage(96, 48);
  raw.rgba.fill(Buffer.from([15, 30, 50, 255]));
  const playerRef = dir + "player.png";
  writeFileSync(join(root, playerRef), encodePng(raw));
  const post = t.mock.method(globalThis, "fetch", async () =>
    arkPngResponse(encodePng(raw)),
  );
  const type = "grass",
    out = dir + "cherry.png";
  const first = await gen({
    action: "generate",
    type,
    prompt: "Cherry flowers.",
    out,
    playerRef,
    reference: "ignore.png",
  });
  assert.ok(first.details.ok, JSON.stringify(first.details));
  const body = JSON.parse(post.mock.calls[0].arguments[1].body);
  assert.equal(body.size, "1536x768");
  assert.equal(body.background, "transparent");
  assert.equal(body.image.length, 2);
  assert.match(
    body.prompt,
    /Cherry flowers.*green grass.*image 2 as the primary design reference/s,
  );
  assert.match(first.content.at(-1).text, /NOTE: Grass uses/);
  const atPath = (p) => readFileSync(join(root, p));
  const fresh = await gen({ action: "finish", type, source: playerRef, out });
  rmSync(join(root, "tools"), { recursive: true });
  const again = await gen({
    action: "finish",
    type,
    source: first.details.raw,
    out,
  });
  const preview = await previewArt({
    type,
    source: first.details.path,
  });
  for (const result of [first, fresh, again, preview]) {
    assert.match(
      result.content.map((c) => c.text).join("\n"),
      /288 × 396.*Art Card.*Tile PNG.*Item PNG/s,
    );
    assert.deepEqual(atPath(result.details.path), atPath(first.details.path));
    assert.deepEqual(atPath(result.details.preview), Buffer.from(result.content[1].data,"base64"));
    assert.match(atPath(result.details.card).toString(), /Continuous surface/);
  }
  assert.equal(post.mock.callCount(), 1);
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  mkdtempSync,
  realpathSync,
  symlinkSync,
  mkdirSync,
  readdirSync,
  rmSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { encodePng, decodePng } from "../.pi/lib/art-png.ts";
import {
  arkPngResponse,
  useArkImageCredential,
} from "./fixtures/ark-image.mjs";

async function fixture(t, toolName) {
  const cwd = mkdtempSync(join(tmpdir(), "split-art-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const mod = "your_mods/Star";
  const file = (name) => mod + "/.preview/" + name;
  mkdirSync(join(cwd, mod, ".preview"), { recursive: true });
  const reference = file("ref.png");
  const png = (width, height) =>
    encodePng({
      width,
      height,
      rgba: Buffer.alloc(width * height * 4, Buffer.from([32, 64, 128, 255])),
    });
  writeFileSync(join(cwd, reference), png(16, 16));
  const ctx = {
    cwd,
    hasUI: true,
    ui: { confirm: t.mock.fn(async () => true) },
    sessionManager: {
      getEntries: () => [
        { type: "custom", customType: "mod", data: { modPath: mod } },
      ],
    },
  };
  const { default: register } = await import(
    "../.pi/extensions/" + toolName + "-2d-asset.ts"
  );
  let tool;
  register({
    on(event) {
      assert.fail("Unexpected art delivery hook: " + event);
    },
    registerTool(t) {
      tool = t;
    },
    getSettings: () => ({}),
  });
  const run = (params) =>
    tool.execute("split", params, undefined, undefined, ctx);
  const call = async (params) => (await run(params)).details;
  let preview;
  (await import("../.pi/extensions/preview-2d-asset.ts")).default({
    registerTool(value) { preview = value; },
  });
  const inspect = (params) => preview.execute("preview", params, undefined, undefined, ctx);
  const bytes = (path) => readFileSync(join(cwd, path));
  return { cwd, ctx, file, reference, call, run, inspect, png, bytes };
}

test("image preview checks the original grid and returns one inline PNG without writing files", async (t) => {
  const { cwd, ctx, reference, bytes, inspect } = await fixture(t, "process");
  const input = decodePng(bytes(reference));
  input.rgba[0] = 231;
  const png = encodePng(input);
  writeFileSync(join(cwd, reference), png);
  const before = readdirSync(cwd, { recursive: true });
  const { content, details } = await inspect({
    type: "image",
    source: reference,
  });
  assert.deepEqual(
    content.map((c) => c.type),
    ["text", "image"],
  );
  assert.match(content[0].text, /^WARN:.*pixelate.*16 × 16.*16×/s);
  assert.doesNotMatch(content[0].text, /Art Card|modpage/);
  assert.equal(details.card, undefined);
  const result = decodePng(Buffer.from(content[1].data, "base64"));
  assert.deepEqual([result.width, result.height], [256, 256]);
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++)
      assert.equal(
        result.rgba.readUInt32BE((y * 256 + x) * 4),
        input.rgba.readUInt32BE(((y >> 4) * 16 + (x >> 4)) * 4),
      );
  assert.deepEqual(readdirSync(cwd, { recursive: true }), before);
  assert.deepEqual(bytes(reference), png);
  assert.equal(ctx.ui.confirm.mock.callCount(), 0);
  await assert.rejects(
    inspect({ type: "image", source: "your_mods/Other/file.png" }),
    /INVALID_PATH/,
  );
});

test("image preview keeps complete extracted sheets, including gaps and the last row", async (t) => {
  const { cwd, ctx, inspect, png } = await fixture(t, "process");
  const dir = join(cwd, ".preview/terraria-assets-v1");
  mkdirSync(dir, { recursive: true });
  ctx.sessionManager.getEntries = () => [];
  for (const [w, h, pw, ph, zoom] of [
    [40, 1120, 40, 1120, "1"],
    [360, 224, 720, 448, "2"],
    [48, 32, 384, 256, "8"],
    [22, 26, 264, 312, "12"],
    [112, 100, 336, 300, "3"],
    [256, 512, 256, 512, "1"],
    [32, 640, 96, 1920, "3"],
    [200, 3200, 125, 2000, "63%"],
    [400, 60, 2000, 300, "5"],
    [402, 60, 1608, 240, "4"],
    [1600, 80, 1600, 80, "1"],
    [2000, 100, 2000, 100, "1"],
  ]) {
    const source = join(dir, "Sheet_01234567.png");
    const sheet = decodePng(png(w, h));
    sheet.rgba.fill(0, w * 4 * 20, w * 4 * 22);
    sheet.rgba.fill(255, w * 4 * (h - 2));
    const data = encodePng(sheet);
    writeFileSync(source, data);
    const r = await inspect({ type: "image", source });
    assert.match(r.content[0].text, /PASS.*Consistent 2 × 2/s);
    const view = decodePng(Buffer.from(r.content[1].data, "base64"));
    assert.deepEqual([view.width, view.height], [pw, ph]);
    assert.equal(r.details.scale, Math.max(pw, ph) / Math.max(w, h));
    assert.ok(
      r.content[0].text.includes(zoom.endsWith("%") ? zoom : zoom + "×"),
    );
    assert.ok(r.content[0].text.includes(pw + " × " + ph + " px"));
    assert.equal(view.rgba[0], 32);
    assert.equal(view.rgba[pw * 4 * Math.ceil((20 * ph) / h) + 3], 0);
    assert.equal(view.rgba.at(-4), 255);
    assert.deepEqual(readFileSync(source), data);
  }
});

test("a source grid defect stays visible in the report even when scaling hides it", async (t) => {
  const { cwd, reference, inspect, png } = await fixture(t, "process");
  const original = decodePng(png(4000, 4));
  original.rgba[4] = 99;
  writeFileSync(join(cwd, reference), encodePng(original));
  const r = await inspect({ type: "image", source: reference });
  assert.match(r.content[0].text, /^WARN:.*pixelate.*50%/s);
  const image = decodePng(Buffer.from(r.content[1].data, "base64"));
  assert.equal(image.width, 2000);
  assert.equal(image.rgba.includes(99), false);
});

test("image preview handles blank layers, edits in place, and invalid inputs without creating output", async (t) => {
  const { cwd, reference, inspect, bytes, png, file } = await fixture(
    t,
    "process",
  );
  const check = (source = reference) => inspect({ type: "image", source });
  const before = readdirSync(cwd, { recursive: true });
  const clear = encodePng({
    width: 40,
    height: 56,
    rgba: Buffer.alloc(40 * 56 * 4),
  });
  writeFileSync(join(cwd, reference), clear);
  const empty = await check();
  assert.match(empty.content[0].text, /no visible pixels/i);
  assert.equal(empty.content[1].type, "image");
  writeFileSync(join(cwd, reference), png(16, 16));
  const update = await check();
  assert.notEqual(empty.content[1].data, update.content[1].data);
  assert.deepEqual((await check()).content, update.content);
  await assert.rejects(check({ head: reference }), /INVALID_PATH/);
  const missing = await check(file("missing.png"));
  assert.equal(missing.details.ok, false);
  assert.equal(missing.content.length, 1);
  writeFileSync(join(cwd, reference), "not a PNG");
  await assert.rejects(check(), /PNG/);
  assert.equal(bytes(reference).toString(), "not a PNG");
  assert.deepEqual(readdirSync(cwd, { recursive: true }), before);
});

test("mixed grid preview keeps the card and names the source for optional repair", async (t) => {
  const { cwd, reference, file, run, inspect, bytes } = await fixture(t, "process");
  const image = decodePng(bytes(reference));
  image.rgba[0] = 235;
  const mixed = encodePng(image);
  writeFileSync(join(cwd, reference), mixed);
  const preview = await inspect({ type: "item", source: reference });
  assert.match(preview.content[0].text, /^WARN\n/);
  assert.match(
    preview.content.at(-1).text,
    /WARN: .*ref\.png.*2 × 2.*action=pixelate/s,
  );
  assert.ok(bytes(preview.details.card).toString().includes(mixed.toString("base64")));
  assert.deepEqual(bytes(reference), mixed);
  await assert.rejects(run({ action: "pixelate", source: reference, out: "your_mods/Other/icon.png" }));
  await assert.rejects(run({ action: "pixelate", source: reference }));
  const clean = file("clean.png");
  image.rgba[0] = 32;
  writeFileSync(join(cwd, clean), encodePng(image));
  const again = await inspect({ type: "item", source: clean });
  assert.doesNotMatch(again.content.at(-1).text, /pixelate|WARN/);
});

test("pixelate uses the dominant color offline and preserves canvas, placement and prior versions", {
  skip: !process.env.UNFAKE_BIN && !(process.platform === "darwin" && process.arch === "arm64") &&
    !(process.platform === "win32" && process.arch === "x64"),
}, async t => {
  const { cwd, reference, file, run, inspect, bytes, ctx } = await fixture(t, "process");
  t.mock.method(globalThis, "fetch", () => assert.fail("network"));
  for (const [width, height] of [[20, 18], [21, 19]]) {
    const rgba = Buffer.alloc(width * height * 4);
    for (let y = 2; y < 16; y++) for (let x = 2; x < 18; x++)
      rgba.set([Math.floor(x / 2) + 10 * Math.floor(y / 2), 64, 128, 255], 4 * (y * width + x));
    const expected = Buffer.from(rgba);
    rgba[4 * (2 * width + 2)] = 235;
    // Equal frequencies must give identical colors across frames and retries.
    for (let x = 2; x < 18; x += 2) {
      const i = (6 * width + x) * 4;
      rgba[i + 4] = 198;
      rgba[i + 4 * width] = x % 4 ? 198 : 180;
      if (!(x % 4)) rgba[i + 4 * width + 4] = 220;
    }
    const source = encodePng({ width, height, rgba });
    writeFileSync(join(cwd, reference), source);
    const request = { action: "pixelate", source: reference, out: file("grid" + width + ".png") };
    const result = await run(request);
    assert.equal(result.content[0].text, "PASS\nPNG: " + request.out);
    assert.equal(result.details.card, undefined);
    assert.deepEqual(bytes(reference), source);
    const image = decodePng(bytes(request.out));
    assert.deepEqual([image.width, image.height], [width, height]);
    assert.deepEqual(image.rgba, expected);
    const copy = await run({ ...request, source: request.out });
    assert.match(copy.content[0].text, /OUTPUT_CONFLICT/);
    assert.deepEqual(bytes(copy.details.path), bytes(request.out));
    const checked = await inspect({type:"item",source:request.out});
    assert.doesNotMatch(checked.content[0].text, /pixelate|WARN/);
  }
  assert.equal(ctx.ui.confirm.mock.callCount(), 0);
});

test("optional outline shades thick and thin edges without changing the source or interior", async (t) => {
  const { cwd, reference, file, bytes, run } = await fixture(t, "process");
  const src = decodePng(bytes(reference));
  const solid = Buffer.from([200, 100, 50, 255]);
  src.rgba.fill(solid);
  writeFileSync(join(cwd, reference), encodePng(src));
  const original = bytes(reference);
  const params = { action: "outline", source: reference, out: file("edge.png") };
  const result = await run(params);
  assert.equal(result.content[0].text, "PASS\nPNG: " + params.out);
  assert.equal(result.details.card, undefined);
  const adaptive = decodePng(bytes(params.out));
  assert.deepEqual([...adaptive.rgba.subarray(0, 4)], [40, 20, 10, 255]);
  assert.deepEqual(adaptive.rgba.subarray(136, 140), solid);
  const uniform = await run({ ...params, outline: "uniform" });
  assert.match(uniform.content[0].text, /OUTPUT_CONFLICT/);
  const flat = decodePng(bytes(uniform.details.path));
  assert.deepEqual([...flat.rgba.subarray(0, 4)], [104, 52, 26, 255]);
  assert.deepEqual(bytes(reference), original);
  src.rgba.fill(0);
  for (const offset of [0, 4, 64, 68]) src.rgba.set(solid, offset);
  writeFileSync(join(cwd, reference), encodePng(src));
  const thin = await run({ ...params, out: file("thin.png"), outline: "adaptive" });
  const image = decodePng(bytes(thin.details.path));
  for (const offset of [0, 4, 64, 68])
    assert.deepEqual([...image.rgba.subarray(offset, offset + 4)], [168, 84, 42, 255]);
});

test("outline preserves odd canvas sizes, per-pixel alpha, transparent pixels and unrestricted colors", async (t) => {
  const { cwd, reference, file, bytes, call } = await fixture(t, "process");
  const width = 21, height = 19;
  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) rgba.set([i % 256, 128, 50, i % 13 ? 150 : 0], i * 4);
  const source = encodePng({ width, height, rgba });
  writeFileSync(join(cwd, reference), source);
  const out = file("outlined.png");
  await call({ action: "outline", source: reference, out });
  const image = decodePng(bytes(out));
  assert.deepEqual([image.width, image.height], [width, height]);
  const colors = new Set();
  for (let i = 0; i < rgba.length; i += 4) {
    assert.equal(image.rgba[i + 3], rgba[i + 3]);
    if (!rgba[i + 3]) assert.equal(image.rgba.readUInt32BE(i), rgba.readUInt32BE(i));
    else colors.add(image.rgba.readUInt32BE(i));
  }
  assert.ok(colors.size > 48);
  assert.ok(image.rgba.at(-3) < 128);
  await assert.rejects(call({ action: "outline", source: reference, out: "your_mods/Other/out.png" }));
});

test("concurrent first video calls both reach Ark settings under the desktop loader", async (t) => {
  const { cwd, ctx, file, reference } = await fixture(t, "generate");
  useArkImageCredential(t, cwd);
  const { createJiti } =
    await import("../../pi-desktop/node_modules/jiti/lib/jiti.mjs");
  const loader = createJiti(import.meta.url, {
    moduleCache: false,
    tryNative: false,
  });
  const { runArtGeneration } = await loader.import(
    "../.pi/lib/art-generation.ts",
  );
  // Stop before reading credentials or submitting a paid request.
  const settings = {
    getSettings() {
      throw Error("TEST_STOP");
    },
  };
  const generate = (name) =>
    runArtGeneration(
      {
        action: "generate",
        type: "video",
        video: "submit",
        name,
        modDir: "your_mods/Star",
        firstFrame: reference,
        prompt: name,
        videoOut: join(cwd, file(name + ".mp4")),
      },
      ctx,
      settings,
    );
  const results = await Promise.all([generate("walk"), generate("attack")]);
  assert.deepEqual(
    results.map((r) => r.code),
    ["TEST_STOP", "TEST_STOP"],
  );
});

for (const action of ["recolor", "animate"]) {
  test(action + " writes one PNG and only the requested card", async (t) => {
    const { cwd, file, reference, run, bytes } = await fixture(t, "process");
    const options =
      action === "recolor"
        ? { mode: "hue", targetColor: "#9933FF" }
        : { animation: "twinkle", frames: 6, duration: 1 };
    const request = {
      action,
      source: reference,
      out: file("star.png"),
      ...options,
    };
    if (action === "animate") request.type = "item";
    const plain = await run(request);
    if (action === "recolor") {
      assert.equal(plain.content.length, 1);
      assert.equal(plain.details.card, undefined);
      assert.equal(plain.details.preview, undefined);
      assert.match(plain.content[0].text, /^PASS\nPNG: .*star\.png/);
      assert.deepEqual(readdirSync(join(cwd, file(""))).sort(), [
        "ref.png",
        "star.png",
      ]);
    } else {
      assert.ok(plain.details.card);
      await assert.rejects(run({ ...request, type: "food" }), /INVALID_ACTION/);
    }
    const item = await run({ ...request, type: "item" });
    const png = item.details.output ?? item.details.path;
    assert.notEqual(png, request.out);
    assert.deepEqual(bytes(png), bytes(request.out));
    assert.equal(item.details.card, png.replace(/\.png$/, ".modpage.html"));
    assert.deepEqual(
      item.content.map((c) => c.type),
      ["text", "image", "text"],
    );
    assert.ok(
      item.content.at(-1).text.includes("[Item Art Card](" + item.details.card + ")"),
    );
    assert.ok(item.content.at(-1).text.includes("[Finished PNG](" + png + ")"));
    assert.doesNotMatch(
      item.content[0].text,
      /Send |Show |preview\.png|comparison\.png/,
    );
    const html = bytes(item.details.card).toString();
    assert.ok(html.includes(bytes(png).toString("base64")));
    if (action === "animate") {
      assert.match(item.content[0].text, /Frames: 6\nTicks per frame: 10/);
      assert.match(html, /loop/);
      assert.match(item.content.at(-1).text, /\[Animation preview\]\(.*\.apng\)/);
      assert.notEqual(item.details.animationPreview, plain.details.animationPreview);
    }
    assert.equal(
      readdirSync(join(cwd, file(""))).length,
      action === "animate" ? 7 : 4,
    );
  });
}

test("an existing card stays intact and a packaged PNG keeps its card outside the package", async (t) => {
  const { cwd, file, reference, call, bytes } = await fixture(t, "process");
  const target = "your_mods/Star/src/Star/Items/Item_75.png";
  const previous = file("Item_75.modpage.html");
  writeFileSync(join(cwd, previous), "prior card");
  const params = {
    action: "recolor",
    source: reference,
    out: target,
    mode: "hue",
    targetColor: "#6789ab",
    type: "item",
  };
  const result = await call(params);
  assert.equal(result.path, target);
  assert.equal(bytes(previous).toString(), "prior card");
  assert.match(result.card, /\.preview\/Item_75_[\da-f-]{36}\.modpage\.html$/);
  assert.deepEqual(readdirSync(join(cwd, "your_mods/Star/src/Star/Items")), [
    "Item_75.png",
  ]);
});

test("preview publishes only the card and links the existing PNG", async (t) => {
  const { cwd, ctx, file, inspect: run, run: processImage, bytes, png } = await fixture(t, "process");
  t.mock.method(globalThis, "fetch", () => assert.fail("network"));
  const source = "your_mods/Star/src/Star/Red (A)#1.png";
  const original = png(22, 30);
  mkdirSync(join(cwd, "your_mods/Star/src/Star"), { recursive: true });
  writeFileSync(join(cwd, source), original);
  const input = { source, type: "item" };
  await assert.rejects(processImage({ ...input, action: "preview" }));
  const { details, content } = await run(input);
  assert.equal(details.path, source);
  assert.equal(details.card, file("Red (A)#1.modpage.html"));
  assert.deepEqual(
    content.map((c) => c.type),
    ["text", "image", "text"],
  );
  assert.deepEqual(content.slice(-1), [
    {
      type: "text",
      text: "[Item Art Card](your_mods/Star/.preview/Red%20%28A%29%231.modpage.html)\n\n[Finished PNG](your_mods/Star/src/Star/Red%20%28A%29%231.png)",
    },
  ]);
  const html = bytes(details.card).toString();
  assert.ok(html.includes(original.toString("base64")));
  assert.doesNotMatch(html, />Original</);
  assert.deepEqual(readdirSync(join(cwd, file(""))).sort(), [
    "Red (A)#1.modpage.html",
    "ref.png",
  ]);
  const again = await run(input);
  assert.notEqual(again.details.card, details.card);
  assert.deepEqual(bytes(source), original);
  assert.equal(bytes(details.card).toString(), html);
  await assert.rejects(
    run({ ...input, out: file("unused.png") }),
    /INVALID_ACTION/,
  );
  writeFileSync(join(cwd, file("bad.png")), "broken");
  await assert.rejects(run({ ...input, source: file("bad.png") }), /PNG/i);
  assert.equal(
    readdirSync(join(cwd, file(""))).some((f) => f.startsWith("bad.modpage")),
    false,
  );
  assert.equal(ctx.ui.confirm.mock.callCount(), 0);
  await assert.rejects(
    run({ ...input, source: "your_mods/Other/icon.png" }),
    /INVALID_PATH/,
  );
  await assert.rejects(run({ ...input, type: undefined }), /INVALID_PREVIEW/);
  for (const action of ["recolor", "outline", "animate"])
    await assert.rejects(processImage({ action, source }), /INVALID_PATH/);
});

test("offline edits chain by output path in the bound project", async (t) => {
  const { ctx, file, reference, call, bytes } = await fixture(t, "process");
  t.mock.method(globalThis, "fetch", () => assert.fail("network"));
  const change = {
    action: "recolor",
    source: reference,
    out: file("v1.png"),
    mode: "map",
    map: { "#204080": "#447766" },
  };
  const first = await call(change);
  assert.equal(first.path, change.out);
  assert.equal(decodePng(bytes(first.path)).rgba[0], 68);
  const second = await call(change);
  assert.notEqual(second.path, first.path);
  const loop = await call({
    action: "animate",
    type: "item",
    source: first.path,
    out: file("v2.png"),
    animation: "twinkle",
    frames: 6,
    duration: 1,
    crop: [0, 0, 12, 12],
  });
  assert.equal(loop.animation.ticksPerFrame, 10);
  assert.equal(decodePng(bytes(loop.output)).height, 84);
  assert.equal(loop.preview, undefined);
  assert.equal(ctx.ui.confirm.mock.callCount(), 0);
  await assert.rejects(
    call({ ...change, out: "your_mods/Other/x.png" }),
    /INVALID_PATH/,
  );
});

test("image generation keeps new colors and finishes the cached raw offline", async (t) => {
  const { ctx, cwd, reference, call, file, bytes } = await fixture(
    t,
    "generate",
  );
  useArkImageCredential(t, cwd);
  const network = t.mock.method(globalThis, "fetch", async (_, init) => {
    const [w, h] = JSON.parse(init.body).size.split("x").map(Number);
    const rgba = Buffer.alloc(w * h * 4, Buffer.from([255, 0, 0, 255]));
    return arkPngResponse(encodePng({ width: w, height: h, rgba }));
  });
  const args = {
    action: "generate",
    type: "image",
    reference,
    prompt: "Purple star",
    out: file("star.png"),
    size: [32, 32],
    block: 2,
  };
  const first = await call(args);
  assert.equal(first.ok, true, JSON.stringify(first));
  assert.equal(first.card, undefined);
  assert.equal(first.preview, undefined);
  assert.equal(decodePng(bytes(first.path)).width, 32);
  const body = JSON.parse(network.mock.calls[0].arguments[1].body);
  assert.equal(body.image.length, 1);
  assert.equal(body.prompt, args.prompt);
  assert.equal(JSON.parse(bytes(first.request)).recipe.palette, undefined);
  const color = (path) => decodePng(bytes(path)).rgba.toString("hex", 0, 4);
  assert.equal(color(first.path), "ff0000ff");
  const again = await call({
    action: "finish",
    type: "item",
    reference,
    source: first.raw,
    out: file("next.png"),
  });
  assert.deepEqual(bytes(again.path), bytes(first.path));
  assert.equal(again.card, file("next.modpage.html"));
  assert.ok(
    bytes(again.card).toString().includes(bytes(again.path).toString("base64")),
  );
  assert.equal((await call(args)).code, "OUTPUT_EXISTS");
  const blue = ["#204080"];
  const remapped = await call({
    action: "finish",
    type: "image",
    source: first.raw,
    palette: blue,
    out: file("remapped.png"),
  });
  assert.equal(color(remapped.path), "204080ff");
  const item = await call({
    ...args,
    type: "item",
    out: file("item.png"),
    palette: blue,
  });
  const tinted = JSON.parse(network.mock.calls[1].arguments[1].body);
  assert.equal(tinted.image.length, 1);
  assert.equal(
    tinted.prompt,
    args.prompt + " Use this color palette: #204080.",
  );
  assert.deepEqual(JSON.parse(bytes(item.request)).recipe.palette, blue);
  assert.equal(color(item.path), "204080ff");
  assert.equal(item.card, file("item.modpage.html"));
  assert.equal(item.preview, undefined);
  assert.ok(
    bytes(item.card).toString().includes(bytes(item.path).toString("base64")),
  );
  assert.equal(ctx.ui.confirm.mock.callCount(), 2);
  assert.equal(network.mock.callCount(), 2);
});

test("a video resumes by task ID and reuses its downloaded MP4", async (t) => {
  const { ctx, cwd, reference, call, file, bytes } = await fixture(
    t,
    "generate",
  );
  useArkImageCredential(t, cwd);
  const mp4 = readFileSync(
    join(import.meta.dirname, "fixtures/battle-video.mp4"),
  );
  const network = t.mock.method(globalThis, "fetch", async (url, init) => {
    if (init.method === "POST") return Response.json({ id: "clip-id" });
    if (String(url) === "https://example.com/clip") return new Response(mp4);
    return Response.json({
      status: "succeeded",
      content: { video_url: "https://example.com/clip" },
    });
  });
  const args = {
    action: "generate",
    type: "video",
    reference,
    prompt: "Walk",
    out: file("walk.mp4"),
  };
  await assert.rejects(
    call({ ...args, size: [32, 32] }),
    /INVALID_VIDEO_OPTIONS/,
  );
  assert.equal(network.mock.callCount(), 0);
  const first = await call(args);
  assert.equal(first.taskId, "clip-id", JSON.stringify(first));
  assert.equal((await call(args)).code, "OUTPUT_EXISTS");
  const resume = {
    action: "resume",
    type: "video",
    taskId: first.taskId,
    out: args.out,
  };
  const result = await call(resume);
  assert.equal(result.path, args.out, JSON.stringify(result));
  assert.deepEqual(bytes(result.path), mp4);
  assert.equal(
    (await call({ action: "resume", type: "video", taskId: first.taskId }))
      .path,
    args.out,
  );
  await assert.rejects(call({ ...resume, taskId: "wrong" }), /INVALID_TASK/);
  const selected = await call({
    action: "finish",
    type: "video",
    taskId: first.taskId,
    frames: [1, 6, 9],
  });
  assert.deepEqual(selected.frames, [1, 6, 9], JSON.stringify(selected));
  assert.equal(network.mock.callCount(), 3);
  assert.equal(ctx.ui.confirm.mock.callCount(), 1);
});

test("playerRef stays image 2 with or without a text palette", async (t) => {
  const { cwd, reference, call, file, png, bytes } = await fixture(
    t,
    "generate",
  );
  useArkImageCredential(t, cwd);
  const playerRef = file("design.png");
  writeFileSync(join(cwd, playerRef), png(42, 42));
  const palette = file("colors.txt");
  writeFileSync(join(cwd, palette), "#ff0000\n#204080\n");
  const requests = [];
  t.mock.method(globalThis, "fetch", async (_, init) => {
    requests.push(JSON.parse(init.body));
    return arkPngResponse(png(1024, 1024));
  });
  for (const colors of [undefined, palette]) {
    const result = await call({
      action: "generate",
      type: "image",
      reference,
      playerRef,
      palette: colors,
      prompt: "Star",
      out: file("star" + requests.length + ".png"),
    });
    assert.ok(result.ok, JSON.stringify(result));
    const body = requests.at(-1);
    assert.equal(body.image.length, 2);
    assert.equal(
      body.image[1],
      "data:image/png;base64," + bytes(playerRef).toString("base64"),
    );
    assert.equal(
      body.prompt,
      "Star Use image 2 as the primary design reference." +
        (colors ? " Use this color palette: #ff0000, #204080." : ""),
    );
    assert.deepEqual(JSON.parse(bytes(result.request)).references, [
      "style.png",
      "identity.png",
    ]);
  }
});

test("a static image fits edge content into the native grid on generation and finish", async (t) => {
  const { cwd, reference, call, file, bytes } = await fixture(t, "generate");
  useArkImageCredential(t, cwd);
  // The response has a different canvas and a wide subject touching the right edge.
  const width = 91,
    height = 57;
  const rgba = Buffer.alloc(width * height * 4);
  for (let y = 2; y < 18; y++)
    rgba.fill(
      Buffer.from([255, 80, 0, 255]),
      (y * width + 59) * 4,
      (y + 1) * width * 4,
    );
  const raw = encodePng({ width, height, rgba });
  const post = t.mock.method(globalThis, "fetch", async () =>
    arkPngResponse(raw),
  );
  const first = await call({
    action: "generate",
    type: "image",
    prompt: "Flame",
    reference,
    out: file("flame.png"),
  });
  assert.ok(first.ok, JSON.stringify(first));
  assert.deepEqual(bytes(first.raw), raw);
  const again = await call({
    action: "finish",
    type: "image",
    source: first.raw,
    out: file("again.png"),
  });
  assert.deepEqual(bytes(again.path), bytes(first.path));
  assert.equal(post.mock.callCount(), 1);
  const result = decodePng(bytes(first.path));
  assert.deepEqual([result.width, result.height], [16, 16]);
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++)
      assert.equal(
        result.rgba[4 * (16 * y + x) + 3],
        y >= 4 && y < 12 ? 255 : 0,
      );
});

test("food uses one local reference, fits three rows and finishes offline", async (t) => {
  const { cwd, reference, file, bytes, run, call } = await fixture(
    t,
    "generate",
  );
  useArkImageCredential(t, cwd);
  const cache = join(cwd, ".preview/terraria-assets-v1");
  mkdirSync(cache, { recursive: true });
  mkdirSync(join(cwd, "tools"));
  const duck = join(cache, "Item_4032_12345678.png");
  const pixels = Buffer.alloc(28 * 72 * 4);
  pixels.fill(Buffer.from([200, 20, 40, 255]), 0, 28 * 22 * 4);
  pixels.fill(255, 28 * 24 * 4);
  writeFileSync(duck, encodePng({ width: 28, height: 72, rgba: pixels }));
  writeFileSync(
    join(cwd, "tools/find-game-asset-worker.ts"),
    `
    import { workerData, parentPort } from "node:worker_threads";
    parentPort.postMessage(workerData.params.key === "Images/Item_4032"
      ? { item: { png: ${JSON.stringify(realpathSync(duck))} } } : {});
  `,
  );
  const post = t.mock.method(globalThis, "fetch", async (_, init) => {
    const body = JSON.parse(init.body);
    assert.equal(body.size, "1024x1024");
    assert.equal(body.image.length, 2);
    assert.match(body.prompt, /primary design reference/);
    const style = decodePng(Buffer.from(body.image[0].split(",")[1], "base64"));
    assert.equal(style.rgba.readUInt32BE(4 * (512 * 1024 + 512)), 0xc81428ff);
    const raw = Buffer.alloc(160 * 96 * 4, Buffer.from([55, 140, 80, 255]));
    return arkPngResponse(encodePng({ width: 160, height: 96, rgba: raw }));
  });
  const { details: food, content } = await run({
    action: "generate",
    type: "food",
    prompt: "Pear",
    playerRef: reference,
    reference: "ignored.png",
    size: [64, 96],
    block: 1,
    out: file("pear.png"),
  });
  assert.ok(food.ok, JSON.stringify(food));
  assert.match(content.at(-1).text, /NOTE: Food uses the built-in style reference/);
  assert.match(content.at(-1).text, /NOTE: Food uses a 40 × 126 PNG/);
  assert.match(content.at(-1).text, /\[Art Card\].*\n\n\[Finished PNG\]/);
  const sheet = decodePng(bytes(food.path));
  assert.deepEqual([sheet.width, sheet.height], [40, 126]);
  const ranges = [];
  for (let row = 0; row < 3; row++) {
    const x = [],
      y = [];
    for (let j = 0; j < 42; j++)
      for (let i = 0; i < 40; i++)
        if (sheet.rgba[4 * ((row * 42 + j) * 40 + i) + 3]) {
          x.push(i);
          y.push(j);
        }
    ranges.push([
      Math.min(...x),
      Math.min(...y),
      Math.max(...x),
      Math.max(...y),
    ]);
  }
  assert.deepEqual(ranges, [
    [0, 8, 39, 31],
    [10, 14, 29, 25],
    [10, 26, 29, 37],
  ]);
  const again = await call({
    action: "finish",
    type: "food",
    source: food.raw,
    out: file("again.png"),
  });
  assert.deepEqual(bytes(again.path), bytes(food.path));
  assert.ok(again.card);
  assert.equal(post.mock.callCount(), 1);
});

test("existing food keeps its layout and supports card-only delivery", async (t) => {
  const { cwd, file, call, inspect, bytes, png } = await fixture(t, "process");
  const source = file("apple.png");
  writeFileSync(join(cwd, source), png(24, 84));
  const r = await call({
    action: "recolor",
    type: "food",
    source,
    mode: "hue",
    targetColor: "#783CFF",
    out: file("purple.png"),
  });
  const sheet = decodePng(bytes(r.path));
  assert.deepEqual([sheet.width, sheet.height], [24, 84]);
  const card = (await inspect({ type: "food", source: r.path })).details;
  assert.notEqual(card.card, r.card);
  for (const path of [r.card, card.card])
    assert.match(bytes(path).toString(), /<h2>Plated<\/h2>/);
  assert.deepEqual(bytes(card.path), bytes(r.path));
});

test("food darkens one logical pixel inside each silhouette", async () => {
  const { foodSheet } = await import("../.pi/lib/food-art.ts");
  const raw = encodePng({
    width: 80,
    height: 80,
    rgba: Buffer.alloc(80 * 80 * 4, Buffer.from([200, 100, 50, 255])),
  });
  const { rgba } = decodePng(await foodSheet(raw));
  const pixel = (x, y) => rgba.readUInt32BE(4 * (y * 40 + x));
  for (const [x, y] of [
    [0, 0],
    [10, 52],
    [10, 102],
  ]) {
    assert.equal(pixel(x, y), 0x68341aff);
    assert.equal(pixel(x + 1, y + 1), 0x68341aff);
    assert.equal(pixel(x + 2, y + 2), 0xc86432ff);
  }
  assert.equal(pixel(10, 40) & 255, 0);
  assert.equal(pixel(10, 100) & 255, 0);
});

test("food shares a 24-color budget across all rows and respects explicit colors", async () => {
  const { foodSheet } = await import("../.pi/lib/food-art.ts");
  const rgba = Buffer.alloc(80 * 80 * 4);
  for (let i = 0; i < 6400; i++)
    rgba.set([(i % 80) * 3, Math.floor(i / 80) * 3, 100, 255], 4 * i);
  const raw = encodePng({ width: 80, height: 80, rgba });
  const colors = (sheet) => {
    const pixels = decodePng(sheet).rgba;
    const set = new Set();
    for (let i = 0; i < pixels.length; i += 4)
      if (pixels[i + 3]) set.add(pixels.readUInt32BE(i));
    return set;
  };
  const automatic = colors(await foodSheet(raw));
  assert.ok(automatic.size > 16 && automatic.size <= 24, automatic.size);
  assert.deepEqual(
    colors(await foodSheet(raw, ["#112233"])),
    new Set([0x112233ff]),
  );
});

for (const type of ["image", "item"]) {
  test(type + " can generate and finish without a style PNG", async (t) => {
    const { cwd, ctx, call, bytes, file, png } = await fixture(t, "generate");
    useArkImageCredential(t, cwd);
    const post = t.mock.method(globalThis, "fetch", async () =>
      arkPngResponse(png(64, 64)),
    );
    const playerRef = file("design.png");
    writeFileSync(join(cwd, playerRef), png(56, 60));
    const cases = [
      {},
      { size: [28, 32] },
      { playerRef },
      {
        playerRef,
        size: [45, 31],
        block: 1,
        palette: ["#ff0000"],
      },
      { palette: ["#ff0000"] },
    ];
    for (const [i, options] of cases.entries()) {
      const result = await call({
        type,
        action: "generate",
        prompt: "Book",
        out: file(i + ".png"),
        ...options,
      });
      assert.ok(result.ok, JSON.stringify(result));
      const body = JSON.parse(post.mock.calls[i].arguments[1].body);
      assert.equal(
        body.prompt,
        "Book" +
          (options.playerRef
            ? " Use image 1 as the primary design reference."
            : "") +
          (options.palette ? " Use this color palette: #ff0000." : ""),
      );
      if (options.playerRef)
        assert.deepEqual(body.image, [
          "data:image/png;base64," + bytes(playerRef).toString("base64"),
        ]);
      else assert.ok(!Object.hasOwn(body, "image"));
      assert.equal(
        ctx.ui.confirm.mock.calls[i].arguments[1],
        options.playerRef
          ? "Send the prompt and reference images to Ark for one paid image?"
          : "Send the prompt to Ark for one paid image?",
      );
      assert.deepEqual(result.check.actual, options.size ?? [32, 32]);
      assert.equal(result.grid.block, options.block ?? 2);
      const job = join(cwd, result.raw, "..");
      const files = readdirSync(job);
      assert.ok(
        !files.includes("style.png") && !files.includes("original.png"),
      );
      if (options.palette) {
        const { width, height, rgba } = decodePng(bytes(result.path));
        const center = Math.floor(height / 2) * width + Math.floor(width / 2);
        assert.equal(rgba.readUInt32BE(4 * center), 0xff0000ff);
      }
      const again = await call({
        action: "finish",
        type,
        source: result.raw,
        out: file(i + "-again.png"),
      });
      assert.ok(again.ok, JSON.stringify(again));
      assert.deepEqual(bytes(again.path), bytes(result.path));
      for (const output of [result, again]) {
        if (type === "item") {
          const html = bytes(output.card).toString();
          assert.doesNotMatch(html, />Original</);
          assert.ok(html.includes(bytes(output.path).toString("base64")));
        } else assert.equal(output.card, undefined);
      }
    }
    assert.equal(post.mock.callCount(), cases.length);
  });
}

test("animated items keep a shared crop, frame order, timing and offline resizing", async (t) => {
  const { cwd, file, run, bytes } = await fixture(t, "generate");
  useArkImageCredential(t, cwd);
  const rgba = Buffer.alloc(128 * 128 * 4);
  // Same square at four different positions. Separate fitting would erase the motion.
  for (let frame = 0; frame < 4; frame++) {
    const x = (frame % 2) * 64 + 8 + frame * 8;
    const y = Math.floor(frame / 2) * 64 + 12;
    for (let row = y; row < y + 24; row++)
      rgba.fill(
        Buffer.from([180, 90, 40, 255]),
        4 * (128 * row + x),
        4 * (128 * row + x + 24),
      );
  }
  const post = t.mock.method(globalThis, "fetch", async (_, init) => {
    const body = JSON.parse(init.body);
    assert.equal(body.size, "1024x1024");
    assert.match(
      body.prompt,
      /^Slide\. Create a four-frame pixel art sprite sheet\./,
    );
    assert.match(body.prompt, /2 × 2 grid, in reading order/);
    assert.ok(!body.image);
    return arkPngResponse(encodePng({ width: 128, height: 128, rgba }));
  });
  const type = "animated_item";
  const { details: r, content } = await run({
    type,
    action: "generate",
    prompt: "Slide.",
    out: file("sprite.png"),
  });
  assert.ok(r.ok, JSON.stringify(r));
  const png = decodePng(bytes(file("sprite.png")));
  assert.deepEqual([png.width, png.height], [32, 136]);
  const starts = [];
  for (let i = 0; i < 4; i++) {
    const row = png.rgba.subarray(i * 34 * 128, (i + 1) * 34 * 128);
    starts.push(Math.floor(row.findIndex((a, j) => j % 4 === 3 && a) / 4) % 32);
    assert.ok(!row.subarray(-256).some(Boolean));
  }
  assert.deepEqual(starts, [0, 6, 10, 16]);
  // Each moving square has a one-block inner outline, including at the sheet edges.
  for (let i = 0; i < 4; i++) {
    const left = 4 * ((34 * i + 14) * 32 + starts[i]);
    assert.equal(png.rgba.readUInt32BE(left), 0x5e2f15ff);
    assert.equal(png.rgba.readUInt32BE(left + 4), 0x5e2f15ff);
    assert.equal(png.rgba.readUInt32BE(left + 8), 0xb45a28ff);
  }
  assert.match(content[0].text, /Frames: 4\nTicks per frame: 6/);
  assert.match(content.at(-1).text, /\[Art Card\]/);
  const html = bytes(r.card).toString();
  const loops = [...html.matchAll(/data:image\/png;base64,([^"]+)/g)]
    .map((m) => Buffer.from(m[1], "base64"))
    .filter((b) => b.includes("acTL"));
  assert.ok(loops.length >= 2);
  for (const b of loops) {
    assert.equal(b.readUInt32BE(b.indexOf("acTL") + 4), 4);
    assert.equal(b.readUInt32BE(b.indexOf("fcTL") + 24), 6 * 65536 + 60);
  }
  const again = await run({
    type,
    action: "finish",
    source: r.raw,
    size: [24, 28],
    duration: 0.6,
    out: file("smaller.png"),
  });
  assert.equal(again.details.animation.ticksPerFrame, 9);
  assert.ok(again.details.card);
  assert.equal(decodePng(bytes(file("smaller.png"))).height, 120);
  assert.equal(post.mock.callCount(), 1);
});

test("animated item recolor and card-only preview use the complete vertical sheet", async (t) => {
  const { cwd, file, bytes, call, inspect } = await fixture(t, "process");
  const source = file("book.png");
  const rgba = Buffer.alloc(8 * 60 * 4);
  for (let i = 0; i < 6; i++)
    rgba.fill(Buffer.from([200, 30 + i * 20, 20, 255]), i * 320, i * 320 + 256);
  const original = encodePng({ width: 8, height: 60, rgba });
  writeFileSync(join(cwd, source), original);
  const settings = { type: "animated_item", source, frames: 6, duration: 1.2 };
  const preview = (await inspect(settings)).details;
  assert.equal(preview.path, source);
  assert.deepEqual(bytes(source), original);
  assert.equal(
    readdirSync(join(cwd, file(""))).filter((f) => f.endsWith(".png")).length,
    2,
  );
  const out = file("blue.png");
  const tinted = await call({
    ...settings,
    action: "recolor",
    mode: "hue",
    targetColor: "#318CFF",
    out,
  });
  for (const r of [tinted, preview]) {
    assert.ok(r.ok && r.card);
    assert.equal(r.animation.frames, 6);
    assert.equal(r.animation.ticksPerFrame, 12);
    assert.match(bytes(r.card).toString(), /loop/);
  }
  const after = decodePng(bytes(out));
  assert.notDeepEqual(after.rgba, rgba);
  assert.deepEqual(
    after.rgba.filter((_, i) => i % 4 === 3),
    rgba.filter((_, i) => i % 4 === 3),
  );
});

test("animated item keeps a shared palette and cached timing for a non-square frame", async (t) => {
  const { cwd, call, bytes, file, png } = await fixture(t, "generate");
  useArkImageCredential(t, cwd);
  const reference = file("spell.png"),
    playerRef = file("design.png");
  writeFileSync(join(cwd, reference), png(28, 32));
  writeFileSync(join(cwd, playerRef), png(40, 40));
  const post = t.mock.method(globalThis, "fetch", async (_, init) => {
    const request = JSON.parse(init.body);
    assert.equal(request.image.length, 2);
    assert.match(
      request.prompt,
      /Use image 2 as the primary design reference\. Use this color palette: #123456\.$/,
    );
    return arkPngResponse(png(128, 128));
  });
  const type = "animated_item";
  const r = await call({
    type,
    action: "generate",
    duration: 0.8,
    reference,
    playerRef,
    palette: ["#123456"],
    prompt: "Book",
    out: file("book.png"),
  });
  assert.ok(r.ok && r.review && r.card);
  assert.match(r.issues.join(" "), /All frames match/);
  const f = await call({
    type,
    action: "finish",
    source: r.raw,
    out: file("again.png"),
  });
  assert.deepEqual(bytes(f.path), bytes(r.path));
  assert.equal(f.animation.ticksPerFrame, 12);
  const sheet = decodePng(bytes(f.path));
  assert.deepEqual([sheet.width, sheet.height], [28, 136]);
  const changed = await call({
    type,
    action: "finish",
    source: r.raw,
    size: [48, 48],
    palette: ["#ff0000"],
    out: file("changed.png"),
  });
  const resized = decodePng(bytes(changed.path));
  assert.deepEqual([resized.width, resized.height], [48, 200]);
  for (let i = 0; i < 4; i++)
    assert.equal(
      resized.rgba.readUInt32BE(4 * ((i * 50 + 24) * 48 + 24)),
      0xff0000ff,
    );
  assert.equal(post.mock.callCount(), 1);
});

test("animated items share 24 colors across four frames on generate and finish", async (t) => {
  const { cwd, file, call, bytes } = await fixture(t, "generate");
  useArkImageCredential(t, cwd);
  const rgba = Buffer.alloc(64 * 64 * 4);
  for (let i = 0; i < 4096; i++)
    rgba.set([(i % 64) * 4, Math.floor(i / 64) * 4, 100, 255], i * 4);
  const post = t.mock.method(globalThis, "fetch", async () =>
    arkPngResponse(encodePng({ width: 64, height: 64, rgba })),
  );
  const type = "animated_item";
  const first = await call({
    type,
    action: "generate",
    prompt: "Glow",
    out: file("first.png"),
  });
  const next = await call({
    type,
    action: "finish",
    source: first.raw,
    block: 1,
    out: file("next.png"),
  });
  for (const r of [first, next]) {
    const { rgba } = decodePng(bytes(r.path));
    const colors = new Set();
    for (let i = 0; i < rgba.length; i += 4)
      if (rgba[i + 3]) colors.add(rgba.readUInt32BE(i));
    assert.equal(colors.size, 24);
    assert.ok(r.card);
  }
  assert.equal(post.mock.callCount(), 1);
});

test("furniture generates a tile sheet, matching icon and selectable states, then replays offline", async (t) => {
  const { cwd, file, run, bytes, png } = await fixture(t, "generate");
  useArkImageCredential(t, cwd);
  const raw = decodePng(png(128, 128));
  const states = ["Closed", "Open <left>", "Open right"];
  for (let y = 0; y < 128; y++)
    for (let x = 0; x < 128; x++)
      raw.rgba[(y * 128 + x) * 4] = [32, 100, 180, 245][
        (x >> 6) + 2 * (y >> 6)
      ];
  const fetch = t.mock.method(globalThis, "fetch", async (_, init) => {
    const body = JSON.parse(init.body);
    assert.match(body.prompt, /2 × 2/);
    for (const state of states) assert.ok(body.prompt.includes(state));
    return arkPngResponse(encodePng(raw));
  });
  const type = "furniture",
    out = file("cabinet.png");
  writeFileSync(join(cwd, file("cabinet.item.png")), png(8, 8));
  const result = await run({
    action: "generate",
    type,
    states,
    tileSize: [3, 2],
    prompt: "A cabinet",
    out,
  });
  const { path, card, item, raw: source } = result.details;
  assert.ok(result.details.ok, JSON.stringify(result.details));
  assert.notEqual(path, out);
  assert.equal(item, path.replace(/\.png$/, ".item.png"));
  assert.ok(bytes(item).length);
  assert.ok(result.content.at(-1).text.includes("[Furniture Art Card](" + card + ")"));
  assert.match(result.content.at(-1).text, /\[Tile PNG\].*\n\n\[Item PNG\]/);
  assert.deepEqual(bytes(result.details.preview), Buffer.from(result.content[1].data,"base64"));
  const sheet = decodePng(bytes(path));
  assert.deepEqual([sheet.width, sheet.height], [108, 72]);
  const at = (x, y) => sheet.rgba.readUInt32BE(4 * (x + y * 108));
  assert.equal(new Set([at(24, 12), at(78, 12), at(24, 48)]).size, 3);
  assert.equal(at(16, 12), 0);
  assert.equal(at(24, 17), 0);
  assert.equal(at(78, 48), 0);
  assert.match(bytes(card).toString(), /Open &lt;left&gt;/);
  const replay = await run({
    type,
    source,
    action: "finish",
    out: file("copy.png"),
  });
  assert.deepEqual(bytes(replay.details.path), bytes(path));
  assert.equal(fetch.mock.callCount(), 1);
});

test("furniture requires tileSize for an uncached PNG and can refresh a card without an icon", async (t) => {
  const { cwd, file, run, bytes, png, ctx } = await fixture(t, "generate");
  const source = file("raw.png"),
    type = "furniture";
  writeFileSync(join(cwd, source), png(72, 72));
  await assert.rejects(
    run({ action: "finish", type, source }),
    /INVALID_TILE_SIZE.*tileSize/,
  );
  const tileSize = [2, 2];
  const { details } = await run({
    tileSize,
    type,
    source,
    action: "finish",
    out: file("desk.png"),
  });
  const sheet = decodePng(bytes(details.path));
  assert.deepEqual([sheet.width, sheet.height], [36, 36]);
  assert.doesNotMatch(bytes(details.card).toString(), /type="radio"/);
  let tool;
  (await import("../.pi/extensions/preview-2d-asset.ts")).default({
    registerTool(v) {
      tool = v;
    },
  });
  rmSync(join(cwd, details.item));
  const unrecognized = await tool.execute("preview", { type, source: details.path }, undefined, undefined, ctx);
  assert.match(unrecognized.content[0].text, /Furniture layout unavailable.*complete sheet/s);
  assert.equal(unrecognized.details.card, undefined);
  const preview = await tool.execute(
    "preview",
    { type, source: details.path, tileSize },
    undefined,
    undefined,
    ctx,
  );
  assert.equal(preview.details.ok, true);
  assert.notEqual(preview.details.card, details.card);
  assert.doesNotMatch(preview.content.at(-1).text, /Item PNG/);
  assert.match(preview.content.at(-1).text, /Tile PNG/);
});

test("furniture ignores soft alpha differences on a half-covered edge but keeps a solid detail", async (t) => {
  const { cwd, file, run, bytes, png } = await fixture(t, "generate");
  const raw = decodePng(png(32, 32));
  // Each 4 × 4 sample starts half covered except for one solid tab on the left.
  for (let y = 0; y < 4; y++) {
    for (let x = 4; x < 32; x++) {
      const high = x >= 12 && x < 16;
      raw.rgba[4 * (y * 32 + x) + 3] = y < 2 ? 48 : high ? 216 : 202;
    }
  }
  // One extra edge pixel above the cutoff tips a tied sample into visibility.
  raw.rgba[4 * 20 + 3] = 100;
  raw.rgba[4 * 24 + 3] = 101;
  const source = file("soft.png");
  writeFileSync(join(cwd, source), encodePng(raw));
  const { details } = await run({
    action: "finish",
    type: "furniture",
    tileSize: [1, 1],
    source,
    out: file("result.png"),
  });
  const { width, rgba } = decodePng(bytes(details.path));
  for (let x = 0; x < 16; x++) {
    assert.equal(rgba[4 * x + 3], x < 2 || x === 12 || x === 13 ? 255 : 0);
    assert.equal(rgba[4 * (2 * width + x) + 3], 255);
  }
  assert.deepEqual(bytes(source), encodePng(raw));
});

test("furniture darkens thicker outlines exponentially on both tiles and icons", async (t) => {
  const { cwd, file, call, bytes } = await fixture(t, "generate");
  const source = file("bars.png");
  for (const transpose of [false, true]) {
    const rgba = Buffer.alloc(32 * 32 * 4);
    // Rotate the same bars. The bottom half is solid to test the upper limit.
    for (let y = 0; y < 32; y++)
      for (let x = 0; x < 32; x++) {
        if (y < 16 && ([1, 4, 8].includes(Math.floor(x / 2)) || x >= 26))
          continue;
        const i = transpose ? x * 32 + y : y * 32 + x;
        rgba.writeUInt32BE(0xc8c8c8ff, i * 4);
      }
    writeFileSync(
      join(cwd, source),
      encodePng({ width: 32, height: 32, rgba }),
    );
    const d = await call({
      type: "furniture",
      action: "finish",
      tileSize: [2, 2],
      source,
      out: file("bar-sheet.png"),
    });
    for (const path of [d.path, d.item]) {
      const im = decodePng(bytes(path));
      const coord = (v) => (im.width === 32 || v < 16 ? v : v + 2);
      const at = (x, y = 6) => {
        const [col, row] = transpose
          ? [coord(y), coord(x)]
          : [coord(x), coord(y)];
        return im.rgba.readUInt32BE(4 * (row * im.width + col));
      };
      assert.deepEqual(
        [0, 4, 10, 18].map((x) => at(x) >>> 24),
        [168, 160, 149, 136],
      );
      assert.equal(at(30, 24) >>> 24, 40);
      assert.equal(at(0, 24), at(30, 24));
      assert.equal(at(2), 0);
      assert.equal(at(20), 0xc8c8c8ff);
    }
  }
});

test("furniture grounds each state after fitting at a shared scale", async (t) => {
  const { cwd, file, run, bytes, png } = await fixture(t, "generate");
  const raw = decodePng(png(160, 40));
  for (let y = 30; y < 40; y++) raw.rgba.fill(0, y * 640, y * 640 + 320);
  const source = file("screen.png");
  writeFileSync(join(cwd, source), encodePng(raw));
  const { details } = await run({
    action: "finish",
    type: "furniture",
    tileSize: [2, 2],
    states: ["A", "B"],
    source,
    out: file("sheet.png"),
  });
  const { width, rgba } = decodePng(bytes(details.path));
  const alpha = (x, y) => rgba[4 * (x + y * width) + 3];
  assert.equal(alpha(42, 33), 255);
  assert.equal(alpha(6, 33), 255);
  // The shorter state stays 12 pixels high. The taller one stays 16.
  assert.equal(alpha(6, 21), 0);
  assert.equal(alpha(6, 22), 255);
  assert.equal(alpha(42, 18), 255);
  assert.equal(alpha(6, 34), 0);
});

test("furniture rejects missing dimensions before confirmation or submission", async (t) => {
  const { cwd, run, ctx, file } = await fixture(t, "generate");
  useArkImageCredential(t, cwd);
  const post = t.mock.method(globalThis, "fetch", async () => {
    throw Error("Unexpected submission");
  });
  await assert.rejects(
    run({
      type: "furniture",
      action: "generate",
      prompt: "A desk",
      out: file("desk.png"),
    }),
    /INVALID_TILE_SIZE: Supply tileSize as \[width, height\] in world tiles/,
  );
  assert.equal(ctx.ui.confirm.mock.callCount(), 0);
  assert.equal(post.mock.callCount(), 0);
});

test("furniture sizes the Ark canvas by footprint and states and distinguishes style and player images", async (t) => {
  const { cwd, file, reference, run, png } = await fixture(t, "generate");
  useArkImageCredential(t, cwd);
  const post = t.mock.method(globalThis, "fetch", async () =>
    arkPngResponse(png(128, 128)),
  );
  for (const [i, [tileSize, count, style, player, size]] of [
    [[2, 1], 1, true, false, "1536x768"],
    [[1, 2], 1, false, false, "768x1536"],
    [[2, 4], 2, false, true, "1024x1024"],
    [[5, 4], 4, true, true, "1200x960"],
    [[8, 1], 1, false, false, null],
  ].entries()) {
    const states =
      count === 1
        ? undefined
        : Array.from({ length: count }, (_, j) => "state " + j);
    const result = await run({
      type: "furniture",
      action: "generate",
      prompt: "A cabinet",
      tileSize,
      states,
      reference: style ? reference : undefined,
      playerRef: player ? reference : undefined,
      out: file("cabinet" + i + ".png"),
    });
    assert.ok(result.details.ok, JSON.stringify(result.details));
    const body = JSON.parse(post.mock.calls[i].arguments[1].body);
    if (size) assert.equal(body.size, size);
    const [w, h] = body.size.split("x").map(Number);
    assert.ok(w * h >= 921600 && w * h <= 4194304);
    if (!size) assert.equal(w / h, 8);
    assert.equal(body.image?.length ?? 0, Number(style) + Number(player));
    assert.doesNotMatch(body.prompt, /width-to-height ratio/);
    assert.ok(
      body.prompt.includes(
        style
          ? "Match the viewing angle, pixel art style and shading of image 1."
          : "Use a front-facing 2D pixel art style for a side-scrolling game.",
      ),
    );
    if (player)
      assert.ok(
        body.prompt.includes(
          "Use image " + (style ? 2 : 1) + " as the primary design reference.",
        ),
      );
    else assert.doesNotMatch(body.prompt, /primary design reference/);
  }
});

test("a wide furniture canvas keeps an oversized style reference and equal state cells", async (t) => {
  const { cwd, file, run, png, reference } = await fixture(t, "generate");
  useArkImageCredential(t, cwd);
  writeFileSync(join(cwd, reference), png(512, 512));
  const post = t.mock.method(globalThis, "fetch", async () =>
    arkPngResponse(png(192, 128)),
  );
  const result = await run({
    action: "generate",
    type: "furniture",
    prompt: "Long shelf",
    tileSize: [12, 1],
    states: ["A", "B", "C", "D", "E"],
    reference,
    out: file("shelf.png"),
  });
  assert.ok(result.details.ok, JSON.stringify(result.details));
  const body = JSON.parse(post.mock.calls[0].arguments[1].body);
  const [w, h] = body.size.split("x").map(Number);
  assert.ok(w / h <= 16 && w / h > 15);
  assert.equal(w % 3, 0);
  assert.equal(h % 2, 0);
  const style = decodePng(Buffer.from(body.image[0].split(",")[1], "base64"));
  assert.deepEqual([style.width, style.height], [w, h]);
});

test("vanilla terrain layouts preview the project pixels with no game installation", async (t) => {
  const { cwd, file, inspect, png, bytes } = await fixture(t, "process");
  for (const [type, key, w, h, soil] of [
    ["block", "Tiles_8", 288, 270],
    ["block", "Tiles_38", 288, 270],
    ["block", "Tiles_385", 324, 90],
    ["block", "Tiles_357", 234, 180],
    ["block", "Tiles_409", 234, 180],
    ["grass", "Tiles_23", 288, 396, "Dirt"],
    ["grass", "Tiles_179", 288, 396, "Stone"],
    ["grass", "Tiles_2", 288, 1980, "Dirt"],
    ["wall", "Wall_186", 468, 180],
    ["wall", "Wall_179", 468, 252],
    ["wall", "Wall_224", 468, 252],
  ]) {
    const source = file(key + ".png"), layoutKey = "Images/" + key, original = png(w, h);
    writeFileSync(join(cwd, source), original);
    const { content, details } = await inspect({ type, source, layoutKey });
    assert.equal(details.ok, true);
    assert.deepEqual(content.map(c => c.type), ["text", "image", "text"]);
    assert.ok(content[0].text.includes(layoutKey));
    assert.ok(content[0].text.includes(w + " × " + h));
    if (soil) assert.ok(content[0].text.includes("Base material: " + soil));
    assert.deepEqual(Buffer.from(content[1].data, "base64"), bytes(details.preview));
    const label = { block: "Block", grass: "Grass", wall: "Wall" }[type];
    assert.ok(content[2].text.includes("[" + label + " Art Card](" + details.card + ")"));
    assert.match(content[2].text, /Preview PNG.*Art Card.*PNG/s);
    const html = bytes(details.card).toString();
    assert.doesNotMatch(html, /page 1 of 16|4 × 4 repeat/);
    assert.ok(html.includes(type === "wall" ? "Window opening" : (soil || "Dirt") + " transition"));
    assert.deepEqual(bytes(source), original);
  }
});

test("extracted terrain uses its original layout and only publishes in the bound project", async (t) => {
  const { cwd, png, inspect, bytes } = await fixture(t, "preview");
  const cache = ".preview/terraria-assets-v1";
  mkdirSync(join(cwd, cache), { recursive: true });
  for (const [type, key, w, h] of [
    ["block", "Tiles_357", 234, 180],
    ["grass", "Tiles_179", 288, 396],
    ["wall", "Wall_179", 468, 252],
  ]) {
    const stem = cache + "/" + key + "_12345678", source = stem + ".png";
    const texture = decodePng(png(w, h));
    // Some original terrain sheets use single-pixel detail.
    texture.rgba[0] = 234;
    const original = encodePng(texture);
    writeFileSync(join(cwd, source), original);
    writeFileSync(join(cwd, stem + ".json"), JSON.stringify({ key: "Images/" + key, source: "vanilla" }));
    const files = readdirSync(join(cwd, cache));
    const {details} = await inspect({type, source: type === "wall" ? join(cwd, source) : source});
    assert.equal(details.layoutKey, "Images/" + key);
    assert.equal(details.path, source);
    assert.deepEqual(details.notes, []);
    assert.match(details.card, /^your_mods\/Star\/\.preview\//);
    assert.match(details.preview, /^your_mods\/Star\/\.preview\//);
    assert.deepEqual(readdirSync(join(cwd, cache)), files);
    assert.deepEqual(bytes(source), original);
    if (type === "wall") {
      assert.match(bytes(details.card).toString(), /3 × 4 repeat/);
      const other = await inspect({type, source, layoutKey:"Images/Wall_224"});
      assert.match(bytes(other.details.card).toString(), /2 × 2 repeat/);
    }
  }
  await assert.rejects(inspect({ type:"block", source:"your_mods/Other/other.png" }), /WRONG_MOD|INVALID_PATH/);
});

test("terrain selection uses layoutKey for equal-sized sheets and recognizes ordinary sizes", async (t) => {
  const { cwd, file, png, inspect, bytes } = await fixture(t, "process");
  for (const [type, width, height] of [["wall",468,180],["block",288,270],["grass",288,396]]) {
    const source = file(type + ".png");
    writeFileSync(join(cwd, source), png(width, height));
    const {details} = await inspect({type, source});
    assert.ok(details.preview && details.card);
  }
  // Encode the page's source coordinates in the marker pixels.
  for (const [type, w, h, keys] of [
    ["wall", 468, 252, ["Wall_179", "Wall_224"]],
    ["block", 234, 180, ["Tiles_357", "Tiles_409"]],
  ]) {
    const source = file("marker.png"), sheet = decodePng(png(w,h));
    for (let i = 0; i < w*h; i++) sheet.rgba[i*4] = Math.floor(i/w/18);
    writeFileSync(join(cwd, source), encodePng(sheet));
    const show = async key => (await inspect({ type, source, layoutKey: "Images/" + key })).details;
    const a = await show(keys[0]), b = await show(keys[1]);
    assert.notDeepEqual(bytes(a.preview), bytes(b.preview));
    assert.deepEqual(bytes((await show(keys[0])).preview), bytes(a.preview));
    assert.match(bytes(a.card).toString(), /3 × 4 repeat/);
    assert.match(bytes(b.card).toString(), /2 × 2 repeat/);
  }
});

test("unknown terrain and unavailable frames return the sheet without invented connections", async (t) => {
  const { reference, inspect } = await fixture(t, "process");
  for (const layoutKey of [undefined, "Images/Tiles_518", "Images/Tiles_385", "Images/Wall_5"]) {
    const {content, details} = await inspect({type:"block",source:reference,layoutKey});
    assert.equal(details.ok,true);
    assert.equal(details.card,undefined);
    assert.equal(content.filter(v=>v.type==="image").length,1);
    assert.match(content[0].text,/NOTE: Showing the complete sheet\. The connection layout is unknown\./);
  }
});

test("terrain block requires a complete template before paid confirmation", async (t) => {
  const { cwd, run, file, reference, ctx } = await fixture(t, "generate");
  useArkImageCredential(t, cwd);
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    assert.fail("Unexpected submission"),
  );
  const p = {
    action: "generate",
    type: "block",
    prompt: "A mineral",
    out: file("ore.png"),
  };
  await assert.rejects(run(p), /INVALID_REFERENCE: .*tile sheet.*reference/);
  await assert.rejects(
    run({ ...p, reference }),
    /INVALID_LAYOUT: .*288 x 270.*16 x 16/,
  );
  assert.equal(ctx.ui.confirm.mock.callCount(), 0);
  assert.equal(fetch.mock.callCount(), 0);
});

test("terrain block explains missing or wrong templates on offline finish", async (t) => {
  const { cwd, run, file, reference, png } = await fixture(t, "generate");
  const source = file("material.png");
  const p = { action: "finish", type: "block", source, out: file("tile.png") };
  writeFileSync(join(cwd, source), png(32, 32));
  await assert.rejects(run(p), /INVALID_REFERENCE: .*tile sheet.*reference/);
  await assert.rejects(
    run({ ...p, reference }),
    /INVALID_LAYOUT: .*288 x 270.*16 x 16/,
  );
});

test("terrain block finishes non-grid and rectangular materials without losing the edges", async (t) => {
  const { cwd, run, bytes, file, reference, png } = await fixture(
    t,
    "generate",
  );
  const source = file("material.png");
  const p = { action: "finish", type: "block", source, out: file("tile.png") };
  writeFileSync(join(cwd, reference), png(288, 270));
  for (const [w, h] of [
    [1000, 1000],
    [96, 64],
    [21, 31],
  ]) {
    const a = decodePng(png(w, h));
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        a.rgba[4 * (y * w + x)] =
          20 + (x >= w / 2 ? 100 : 0) + (y >= h / 2 ? 50 : 0);
    const raw = encodePng(a);
    writeFileSync(join(cwd, source), raw);
    const { details } = await run({ ...p, reference });
    assert.ok(details.ok);
    const sheet = decodePng(bytes(details.path));
    const at = (x, y) => sheet.rgba[4 * (y * sheet.width + x)];
    assert.deepEqual(
      [at(18, 18), at(918, 18), at(18, 842), at(918, 842)],
      [20, 120, 70, 170],
    );
    assert.deepEqual(bytes(source), raw);
  }
});

test("terrain block preserves the template and selects all 16 patches, including on offline replay", async (t) => {
  const { cwd, run, ctx, bytes, file, png, reference } = await fixture(
    t,
    "generate",
  );
  useArkImageCredential(t, cwd);
  const template = decodePng(png(288, 270));
  const pixel = (im, x, y) => im.rgba.readUInt32BE((y * im.width + x) * 4);
  for (let y = 0; y < 270; y++)
    for (let x = 0; x < 288; x++) {
      const offset = (y * 288 + x) * 4;
      if (x % 18 >= 16 || y % 18 >= 16 || y >= 252)
        template.rgba.writeUInt32BE(0, offset);
    }
  template.rgba.writeUInt32BE(0x151515ff, 0);
  template.rgba.writeUInt32BE(0x976b4bff, 90 * 288 * 4);
  template.rgba.writeUInt32BE(0, (54 * 288 + 162) * 4);
  writeFileSync(join(cwd, reference), encodePng(template));
  const raw = decodePng(png(1024, 1024));
  for (let y = 0; y < 1024; y++)
    for (let x = 0; x < 1024; x++)
      raw.rgba[4 * (y * 1024 + x)] = 10 + 15 * ((x >> 8) + 4 * (y >> 8));
  const post = t.mock.method(globalThis, "fetch", async () =>
    arkPngResponse(encodePng(raw)),
  );
  const playerRef = file("player.png");
  writeFileSync(join(cwd, playerRef), png(64, 64));
  const type = "block",
    out = file("ore.png");
  const result = await run({
    action: "generate",
    type,
    reference,
    playerRef,
    prompt: "Blue quartz",
    out,
  });
  assert.ok(result.details.ok, JSON.stringify(result.details));
  const body = JSON.parse(post.mock.calls[0].arguments[1].body);
  assert.equal(body.background, "opaque");
  assert.equal(body.size, "1024x1024");
  assert.match(body.prompt, /tilemap.*Blue quartz/s);
  assert.match(body.prompt, /image 2 as the primary design reference/);
  assert.equal(body.image.length, 2);
  const style = decodePng(Buffer.from(body.image[0].split(",")[1], "base64"));
  assert.deepEqual([style.width, style.height], [1024, 1024]);
  assert.equal(pixel(style, 0, 0), pixel(template, 18, 18));
  const { path, item, card, raw: source } = result.details;
  assert.match(
    result.content.map((c) => c.text).join("\n"),
    /Texture repeat: 4 × 4 tiles[\s\S]*Art Card[\s\S]*Tile PNG[\s\S]*Item PNG/,
  );
  assert.equal(item, file("ore.item.png"));
  assert.deepEqual(bytes(result.details.preview), Buffer.from(result.content[1].data,"base64"));
  const tile = decodePng(bytes(path)),
    icon = decodePng(bytes(item));
  assert.deepEqual(
    [tile.width, tile.height, icon.width, icon.height],
    [1152, 1080, 16, 16],
  );
  assert.equal(pixel(icon, 0, 0), 0);
  assert.equal(pixel(icon, 2, 2), pixel(tile, 164, 56));
  for (let page = 0; page < 16; page++) {
    const x = (page % 4) * 288,
      y = Math.floor(page / 4) * 270;
    assert.equal(
      pixel(tile, x + 18, y + 18),
      pixel(raw, (page % 4) * 256, Math.floor(page / 4) * 256),
    );
    assert.equal(pixel(tile, x, y + 90), 0x976b4bff);
    assert.equal(pixel(tile, x + 16, y), 0);
    assert.equal(pixel(tile, x + 10, y + 260), 0);
  }
  const html = bytes(card).toString();
  for (const label of [
    "Inventory icon",
    "Continuous surface",
    "Dirt transition",
    "Generated texture",
    "feedback",
  ])
    assert.ok(html.includes(label), label);
  rmSync(join(cwd, reference));
  const again = await run({ action: "finish", type, source, out });
  assert.notEqual(again.details.path, path);
  assert.deepEqual(bytes(again.details.path), bytes(path));
  let local;
  (await import("../.pi/extensions/preview-2d-asset.ts")).default({
    registerTool(v) {
      local = v;
    },
  });
  // Change one internal patch after generation. The preview must read the edited sheet.
  tile.rgba.writeUInt32BE(0xff00ffff, 4 * ((270 + 18) * tile.width + 288 + 18));
  writeFileSync(join(cwd, path), encodePng(tile));
  const preview = await local.execute(
    "preview",
    { type, source: path },
    undefined,
    undefined,
    ctx,
  );
  assert.equal(preview.details.item, item);
  assert.notEqual(preview.details.card, card);
  const surface = bytes(preview.details.card)
    .toString()
    .match(
      /<h2>Continuous surface<\/h2><img src="data:image\/png;base64,([^"]+)"/,
    );
  assert.ok(surface);
  const picture = decodePng(Buffer.from(surface[1], "base64"));
  assert.equal(pixel(picture, 16, 16), 0xff00ffff);
  assert.equal(pixel(picture, 80, 80), 0xff00ffff);
  assert.notEqual(pixel(picture, 32, 16), 0xff00ffff);
  assert.equal(post.mock.callCount(), 1);
});

for (const [type, w, h] of [
  ["block", 288, 270],
  ["grass", 288, 396],
  ["wall", 468, 180],
  ["furniture", 36, 40],
]) {
  test(
    type + " recolors existing sheets without generation or preview metadata",
    async (t) => {
      const { cwd, file, reference, run, bytes, png } = await fixture(
        t,
        "process",
      );
      const sheet = decodePng(png(w, h));
      for (let y = 0; y < h; y++)
        sheet.rgba.fill(0, 4 * (y * w + 16), 4 * (y * w + 18));
      const original = encodePng(sheet);
      writeFileSync(join(cwd, reference), original);
      const mask = file("mask.png");
      const selection = decodePng(original);
      selection.rgba.fill(0, 4 * w);
      writeFileSync(join(cwd, mask), encodePng(selection));
      for (const options of [
        { mode: "map", map: { "#204080": "#886633" } },
        { mode: "hue", targetColor: "#30DD80" },
        { mode: "gradient", gradient: ["#0E3B2C", "#D8FFE8"] },
      ]) {
        const out = file(options.mode + ".png");
        const result = await run({
          action: "recolor",
          type,
          source: reference,
          out,
          mask,
          ...options,
        });
        assert.ok(result.details.ok);
        assert.equal(result.details.path, out);
        assert.equal(result.details.card, undefined);
        const image = decodePng(bytes(out));
        assert.deepEqual([image.width, image.height], [w, h]);
        assert.notDeepEqual(
          image.rgba.subarray(0, 3),
          sheet.rgba.subarray(0, 3),
        );
        assert.deepEqual(
          image.rgba.subarray(4 * w),
          sheet.rgba.subarray(4 * w),
        );
        assert.deepEqual(
          image.rgba.subarray(64, 72),
          sheet.rgba.subarray(64, 72),
        );
        assert.deepEqual(bytes(reference), original);
      }
    },
  );
}

test("wall uses the built-in reference, publishes four native variants and replays offline", async (t) => {
  const { cwd, ctx, file, run, png, bytes, reference } = await fixture(
    t,
    "generate",
  );
  useArkImageCredential(t, cwd);
  const cache = join(cwd, ".preview/terraria-assets-v1");
  mkdirSync(cache, { recursive: true });
  mkdirSync(join(cwd, "tools"));
  writeFileSync(join(cache, "Wall_5_12345678.png"), png(468, 180));
  const mask = decodePng(png(468, 252));
  mask.rgba.writeUInt32BE(0, 4 * (108 * 468 + 324));
  writeFileSync(join(cache, "Wall_224_12345678.png"), encodePng(mask));
  writeFileSync(
    join(cwd, "tools/find-game-asset-worker.ts"),
    `
    import {workerData,parentPort} from "node:worker_threads";
    const p=workerData.params;
    parentPort.postMessage(p.action==="extract" && p.source==="vanilla" ? {item:{png:".preview/terraria-assets-v1/"+p.key.slice(7)+"_12345678.png"}} : {});
  `,
  );
  const raw = decodePng(png(32, 32));
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 32; x++)
      raw.rgba[4 * (y * 32 + x)] = 20 + 60 * ((x >> 4) + 2 * (y >> 4));
  const post = t.mock.method(globalThis, "fetch", async () =>
    arkPngResponse(encodePng(raw)),
  );
  const type = "wall",
    out = file("wall.png");
  const first = await run({
    action: "generate",
    type,
    prompt: "One blue crystal.",
    out,
    reference: "ignored.png",
    playerRef: reference,
  });
  assert.ok(first.details.ok, JSON.stringify(first.details));
  const body = JSON.parse(post.mock.calls[0].arguments[1].body);
  assert.equal(body.size, "1024x1024");
  assert.equal(body.background, "opaque");
  assert.equal(body.image.length, 2);
  assert.match(
    body.prompt,
    /One blue crystal[.]\s+Single repeat unit[.].*image 2 as the primary design reference/s,
  );
  assert.match(
    first.content.at(-1).text,
    /NOTE: Walls use the built-in style reference/,
  );
  const { path, item, card, raw: source } = first.details;
  assert.deepEqual(bytes(first.details.preview), Buffer.from(first.content[1].data,"base64"));
  const sheet = decodePng(bytes(path)),
    icon = decodePng(bytes(item));
  assert.deepEqual(
    [sheet.width, sheet.height, icon.width, icon.height],
    [468, 252, 32, 32],
  );
  assert.equal(icon.rgba[3], 0);
  for (const [variant, [x, y]] of [
    [1, 1],
    [2, 1],
    [3, 1],
    [2, 5],
  ].entries())
    assert.equal(
      sheet.rgba[((36 * y + 8) * 468 + 36 * x + 8) * 4],
      20 + 60 * variant,
    );
  assert.match(
    bytes(card).toString(),
    /Wall connections.*Window opening.*Wall sheet · 468 × 252/s,
  );
  rmSync(join(cwd, "tools"), { recursive: true });
  const replay = await run({ type, action: "finish", source, out });
  assert.notEqual(replay.details.path, path);
  assert.deepEqual(bytes(replay.details.path), bytes(path));
  assert.equal(post.mock.callCount(), 1);
  let local;
  (await import("../.pi/extensions/preview-2d-asset.ts")).default({
    registerTool: (v) => (local = v),
  });
  // In the continuous scene, (0,0) has neighbors to the right and below (frame 39).
  sheet.rgba.writeUInt32BE(0x00ddffff, 4 * ((108 + 8) * 468 + 8));
  writeFileSync(join(cwd, path), encodePng(sheet));
  const preview = await local.execute(
    "wall",
    { type, source: path },
    undefined,
    undefined,
    ctx,
  );
  const view = bytes(preview.details.card)
    .toString()
    .match(
      /<h2>Continuous surface<\/h2><img src="data:image\/png;base64,([^"]+)"/,
    );
  assert.ok(view);
  const surface = decodePng(Buffer.from(view[1], "base64"));
  assert.equal(
    surface.rgba.readUInt32BE(4 * (8 * surface.width + 8)),
    0x00ddffff,
  );
  assert.notEqual(preview.details.card, card);
  assert.equal(preview.details.item, item);
  for (const r of [first, replay, preview])
    assert.match(
      r.content.map((c) => c.text).join("\n"),
      /2 × 2 wall cells.*468 × 252.*Art Card.*Wall PNG.*Item PNG/s,
    );
});

test("first_frame: offline character sizing adds motion space and groups paths on conflict", async (t) => {
  const { cwd, file, run, bytes, png, ctx } = await fixture(t, "generate");
  t.mock.method(globalThis, "fetch", () => assert.fail("offline"));
  const source = file("pose.png"),
    out = file("my fox.png");
  const raw = png(80, 40);
  writeFileSync(join(cwd, source), raw);
  writeFileSync(join(cwd, file("my fox.first.png")), "existing");
  for (const [size, width] of [
    [undefined, 144],
    [[48, 48], 108],
    [[36, 36], 80],
  ]) {
    const reply = await run({
      action: "finish",
      type: "first_frame",
      source,
      out,
      size,
    });
    const d = reply.details;
    assert.ok(d.ok, reply.content[0].text);
    assert.notEqual(d.path, out);
    assert.equal(d.firstFrame, d.path.replace(/\.png$/, ".first.png"));
    assert.equal(d.raw, d.path.replace(/\.png$/, ".raw.png"));
    assert.equal(d.card, d.path.replace(/\.png$/, ".modpage.html"));
    assert.deepEqual(bytes(d.raw), raw);
    assert.deepEqual(
      reply.content.map((c) => c.type),
      ["text", "image", "text", "image", "text"],
    );
    assert.deepEqual(
      Buffer.from(reply.content[1].data, "base64"),
      bytes(d.firstFrame),
    );
    assert.match(reply.content[2].text, /Guide comparison is unavailable/);
    assert.match(
      reply.content.at(-1).text,
      /First Frame Card.*\n\n\[First Frame PNG\]/,
    );
    assert.match(reply.content.at(-1).text, /NOTE: OUTPUT_CONFLICT/);
    const html = bytes(d.card).toString();
    assert.doesNotMatch(html, /name="framing"|type="radio"/);
    assert.match(html, /Show background/);
    assert.doesNotMatch(html, /download=/);
    assert.match(reply.content[0].text, /Character size:/);
    assert.ok(!("framing" in d));
    const v = decodePng(bytes(d.firstFrame));
    const side = Math.round(v.width * 0.45);
    const x = Math.floor((v.width - side) / 2);
    const pixel = (x) =>
      v.rgba.readUInt32BE(((v.height / 2) * v.width + x) * 4);
    assert.equal(pixel(x - 1), 0xff00ffff);
    assert.equal(pixel(x), 0x204080ff);
    assert.equal(pixel(x + side - 1), 0x204080ff);
    assert.equal(pixel(x + side), 0xff00ffff);
    const p = decodePng(bytes(d.path));
    assert.deepEqual([p.width, p.height], [width, width]);
    assert.match(reply.content[0].text, /Animation canvas:/);
    assert.doesNotMatch(reply.content[0].text, /Bottom transparent margin/);
    assert.match(html, /Animation canvas/);
    const row = p.rgba.subarray(
      2 * width * width,
      2 * width * width + 4 * width,
    );
    const edge = row.findIndex((v, i) => i % 4 === 3 && v === 255) - 3;
    assert.ok(Math.abs(edge / 4 - (x * width) / v.width) <= 1);
    assert.equal(row.readUInt32BE(edge), 0x112143ff);
    assert.equal(row.readUInt32BE(edge + 8), 0x204080ff);
  }
  assert.equal(bytes(file("my fox.first.png")).toString(), "existing");
  assert.equal(ctx.ui.confirm.mock.callCount(), 0);
});

test("first_frame: retain original design colors and adapt prompt to optional references", async (t) => {
  const { cwd, file, reference, run, bytes, png } = await fixture(
    t,
    "generate",
  );
  useArkImageCredential(t, cwd);
  const requests = [];
  t.mock.method(globalThis, "fetch", async (_, init) => {
    const req = JSON.parse(init.body);
    requests.push(req);
    const [w, h] = req.size.split("x").map(Number);
    return arkPngResponse(png(w, h));
  });
  for (const params of [
    {},
    { playerRef: reference },
    { reference, playerRef: reference },
  ]) {
    const reply = await run({
      action: "generate",
      type: "first_frame",
      prompt: "Front-facing bat.",
      ...params,
      out: file("bat" + requests.length + ".png"),
    });
    assert.ok(reply.details.ok, reply.content[0].text);
    const req = requests.at(-1);
    assert.equal(req.background, "transparent");
    assert.match(
      req.prompt,
      /^Front-facing bat\. Draw one complete full-body pixel art sprite/,
    );
    assert.equal(req.image?.length ?? 0, Object.keys(params).length);
    assert.equal(
      req.prompt.includes("Use image 1 only for pixel art style"),
      !!params.reference,
    );
    if (params.playerRef)
      assert.ok(
        req.prompt.includes(
          "Use image " + req.image.length + " as the primary design reference.",
        ),
      );
    assert.equal(
      decodePng(bytes(reply.details.path)).width,
      params.reference ? 36 : 144,
    );
  }
});

function visibleColors({ rgba }) {
  const colors = new Set();
  for (let i = 0; i < rgba.length; i += 4)
    if (rgba[i + 3]) colors.add(rgba.readUInt32BE(i));
  return colors;
}

test("first_frame: use 48 colors by default, key out conflicts and respect a supplied palette", async (t) => {
  const { cwd, file, run, bytes } = await fixture(t, "generate");
  const source = file("many.png"),
    rgba = Buffer.alloc(64 * 64 * 4);
  for (let j = 0; j < 1024; j++)
    for (let y = 0; y < 2; y++)
      for (let x = 0; x < 2; x++)
        rgba.writeUInt32BE(
          j === 0 ? 0xff00ffff : (j % 128) * 0x1000000 + 0x4080ff,
          4 * ((2 * Math.floor(j / 32) + y) * 64 + 2 * (j % 32) + x),
        );
  writeFileSync(join(cwd, source), encodePng({ width: 64, height: 64, rgba }));
  const options = {
    action: "finish",
    type: "first_frame",
    source,
    out: file("colors.png"),
  };
  const d = (await run(options)).details;
  assert.equal(visibleColors(decodePng(bytes(d.path))).size, 48);
  assert.ok(visibleColors(decodePng(bytes(d.firstFrame))).size > 48);
  assert.notEqual(
    decodePng(bytes(d.firstFrame)).rgba.readUInt32BE(0),
    0xff00ffff,
  );
  const mapped = (await run({ ...options, palette: ["#103060", "#204080"] }))
    .details;
  const b = decodePng(bytes(mapped.path)).rgba;
  for (let i = 0; i < b.length; i += 4)
    assert.ok([0, 0x103060ff, 0x204080ff].includes(b.readUInt32BE(i)));
});

test("first_frame: reframe a padded sprite once and outline the resulting silhouette", async (t) => {
  const { cwd, file, call, bytes } = await fixture(t, "generate");
  const source = file("native.png"),
    rgba = Buffer.alloc(20 * 20 * 4);
  for (let y = 4; y < 16; y++)
    for (let x = 2; x < 10; x++)
      rgba.writeUInt32BE(0x204080ff, 4 * (y * 20 + x));
  writeFileSync(join(cwd, source), encodePng({ width: 20, height: 20, rgba }));
  const d = await call({
    action: "finish",
    type: "first_frame",
    source,
    size: [20, 20],
    out: file("native-out.png"),
  });
  const frame = decodePng(bytes(d.path));
  const { subjectBounds } = await import("../.pi/lib/static-art.ts");
  const [x, y, w, h] = subjectBounds([frame]);
  assert.ok(Math.abs(h - 20) <= 2 && Math.abs(w - 14) <= 2);
  const edge = 4 * (y * frame.width + x);
  assert.equal(frame.rgba.readUInt32BE(edge - 4), 0);
  assert.equal(frame.rgba.readUInt32BE(edge), 0x112143ff);
  assert.equal(frame.rgba.readUInt32BE(edge + 8 + 8 * frame.width), 0x204080ff);
});

test("first_frame: keep tied dominant colors stable on repeated exports", async (t) => {
  const { cwd, file, call, bytes } = await fixture(t, "generate");
  const source = file("stripe.png"),
    rgba = Buffer.alloc(64 * 64 * 4);
  for (let i = 0; i < 64 * 64; i++)
    rgba.writeUInt32BE(i % 2 ? 0x884422ff : 0x224488ff, 4 * i);
  writeFileSync(join(cwd, source), encodePng({ width: 64, height: 64, rgba }));
  const options = {
    type: "first_frame",
    action: "finish",
    source,
    size: [32, 32],
    out: file("preview.png"),
  };
  const a = await call(options),
    b = await call(options);
  assert.ok(bytes(a.path).equals(bytes(b.path)));
});

test("first_frame centers the subject on a custom pixel grid", async (t) => {
  const { cwd, file, call, bytes, png } = await fixture(t, "generate");
  const source = file("pose.png");
  writeFileSync(join(cwd, source), png(80, 60));
  const d = await call({
    type: "first_frame",
    action: "finish",
    source,
    size: [40, 33],
    block: 4,
    out: file("wide.png"),
  });
  const v = decodePng(bytes(d.firstFrame));
  const { subjectBounds, removeChromaKey } =
    await import("../.pi/lib/static-art.ts");
  removeChromaKey(v, d.chromaKey);
  assert.deepEqual([d.width, d.height], [92, 76]);
  const [x, y, w, h] = subjectBounds([v]);
  assert.ok(
    Math.abs(2 * x + w - v.width) <= 1 && Math.abs(2 * y + h - v.height) <= 1,
  );
});

test("first_frame: a second confirmed generation can reuse an output name", async (t) => {
  const { cwd, file, call, png, ctx, bytes } = await fixture(t, "generate");
  useArkImageCredential(t, cwd);
  const network = t.mock.method(globalThis, "fetch", async () =>
    arkPngResponse(png(1024, 1024)),
  );
  const req = {
    type: "first_frame",
    action: "generate",
    prompt: "Fox",
    out: file("fox.png"),
  };
  const first = await call(req),
    second = await call(req);
  assert.ok(first.ok && second.ok, second.code);
  assert.notEqual(second.path, first.path);
  assert.ok(second.raw.startsWith(second.path.slice(0, -4)));
  assert.deepEqual(bytes(first.raw), bytes(second.raw));
  assert.equal(ctx.ui.confirm.mock.callCount(), 2);
  assert.equal(network.mock.callCount(), 2);
});

test("first_frame skill examples execute in sequence with a mock image provider", async (t) => {
  const { cwd, run, bytes, png } = await fixture(t, "generate");
  useArkImageCredential(t, cwd);
  const network = t.mock.method(globalThis, "fetch", async (_, init) => {
    const [w, h] = JSON.parse(init.body).size.split("x").map(Number);
    return arkPngResponse(png(w, h));
  });
  const skill = readFileSync(
    new URL("../.pi/skills/2d-animation/SKILL.md", import.meta.url),
    "utf8",
  );
  for (const match of skill.matchAll(/```json\r?\n([\s\S]*?)\r?\n```/g)) {
    const params = JSON.parse(
      match[1].replaceAll(/your_mods\/\w+\//g, "your_mods/Star/"),
    );
    if (params.type !== "first_frame") continue;
    for (const ref of [params.reference, params.playerRef])
      if (ref) writeFileSync(join(cwd, ref), png(60, 42));
    const before = network.mock.callCount();
    const { details: d, content } = await run(params);
    assert.ok(d.ok, content[0].text);
    assert.equal(
      network.mock.callCount() - before,
      params.action === "finish" ? 0 : 1,
    );
    assert.equal(d.path, params.out);
    assert.deepEqual(
      [d.width, d.height],
      params.size.map((n) => 2 * Math.ceil(n / 0.9)),
    );
    assert.ok(!("framing" in params));
    assert.ok(
      bytes(d.card).toString().includes(bytes(d.raw).toString("base64")),
    );
    if (params.action === "finish")
      assert.deepEqual(bytes(params.source), bytes(d.raw));
  }
});

async function videoFixture(t) {
  const art = await fixture(t, "generate");
  useArkImageCredential(t, art.cwd);
  const firstFrame = art.file("my green pose.png");
  const lastFrame = art.file("target.png");
  for (const [file, color] of [
    [firstFrame, 0x00ff00ff],
    [lastFrame, 0xff00ffff],
  ]) {
    const rgba = Buffer.alloc(1024 * 1024 * 4);
    rgba.fill(Buffer.from([0, 0, 0, 255]));
    rgba.writeUInt32BE(color, 0);
    writeFileSync(
      join(art.cwd, file),
      encodePng({ width: 1024, height: 1024, rgba }),
    );
  }
  const mp4 = readFileSync(
    join(import.meta.dirname, "fixtures/battle-video.mp4"),
  );
  const requests = [];
  const reply = { mp4 };
  const network = t.mock.method(globalThis, "fetch", async (url, init) => {
    if (init.method === "POST") {
      requests.push(JSON.parse(init.body));
      if (reply.uncertain) throw Error("Disconnected");
      return Response.json({ id: "motion-" + requests.length });
    }
    if (String(url) === "https://example.com/clip")
      return new Response(reply.mp4);
    return Response.json({
      status: "succeeded",
      content: { video_url: "https://example.com/clip" },
    });
  });
  const args = {
    type: "video",
    action: "generate",
    firstFrame,
    prompt: "Fly left.",
    out: art.file("flight one.mp4"),
  };
  return { ...art, args, mp4, requests, network, reply, lastFrame };
}

test("Seedance sends original PNGs, waits for the MP4 and reuses the cached result", async (t) => {
  const { args, run, requests, network, ctx, bytes, lastFrame, mp4, cwd } =
    await videoFixture(t);
  for (const end of [undefined, args.firstFrame, lastFrame]) {
    const result = await run({ ...args, lastFrame: end });
    const d = result.details,
      body = requests.at(-1);
    assert.ok(d.ok, result.content[0].text);
    assert.match(body.content[0].text, /Keep the character and all moving parts fully visible within the frame throughout the animation\.$/);
    const images = body.content.slice(1);
    assert.deepEqual(
      images.map((x) => x.role),
      end ? ["first_frame", "last_frame"] : ["first_frame"],
    );
    assert.deepEqual(
      images.map((x) => x.image_url.url),
      [args.firstFrame, end]
        .filter(Boolean)
        .map((f) => "data:image/png;base64," + bytes(f).toString("base64")),
    );
    assert.match(body.content[0].text, /^Fly left\.\s+Keep the camera fixed\./);
    assert.doesNotMatch(
      body.content[0].text,
      /magenta|loop in place|side camera/i,
    );
    assert.deepEqual(
      [
        body.duration,
        body.ratio,
        body.resolution,
        body.generate_audio,
        body.watermark,
      ],
      [4, "adaptive", "480p", false, false],
    );
    assert.deepEqual(bytes(d.path), mp4);
    assert.match(result.content[0].text, /^PASS\nTask ID: motion-\d/);
    assert.ok(
      result.content[0].text.includes(
        "[Source Video](" + d.path.replace(" ", "%20") + ")",
      ),
    );
    if (end) {
      assert.notEqual(d.path, args.out);
      assert.match(result.content[0].text, /OUTPUT_CONFLICT/);
    }
    const before = network.mock.callCount();
    const resumed = await run({
      type: "video",
      action: "resume",
      taskId: d.taskId,
    });
    assert.equal(resumed.details.path, d.path);
    assert.equal(network.mock.callCount(), before);
  }
  assert.equal(requests.length, 3);
  assert.equal(ctx.ui.confirm.mock.callCount(), 3);
  writeFileSync(join(cwd, args.firstFrame), Buffer.from("replaced"));
  const selected = await run({
    type: "video",
    action: "finish",
    taskId: "motion-1",
    frames: [2, 5],
  });
  assert.deepEqual(selected.details.frames, [2, 5]);
  assert.equal(selected.details.paths.length, 2);
  assert.equal(network.mock.callCount(), 9);
});

test("Seedance timeout keeps a task ID and resume never pays again", async (t) => {
  const { args, run, requests, ctx, bytes, mp4, cwd } = await videoFixture(t);
  const timeout = AbortSignal.timeout.bind(AbortSignal);
  const mock = t.mock.method(AbortSignal, "timeout", (ms) =>
    ms === 720000 ? AbortSignal.abort() : timeout(ms),
  );
  const result = await run(args);
  mock.mock.restore();
  assert.match(
    result.content[0].text,
    /^PARTIAL: VIDEO_TASK_PENDING\nTask ID: motion-1\nNEXT: .*resume/i,
  );
  assert.equal(result.details.taskId, "motion-1");
  writeFileSync(join(cwd, args.firstFrame), Buffer.from("replaced"));
  const resume = await run({
    type: "video",
    action: "resume",
    taskId: result.details.taskId,
  });
  assert.deepEqual(bytes(resume.details.path), mp4);
  assert.equal(requests.length, 1);
  assert.equal(ctx.ui.confirm.mock.callCount(), 1);
});

test("Seedance submission uncertainty and failed downloads do not trigger a second POST", async (t) => {
  const { args, run, reply, requests, mp4, bytes, file } =
    await videoFixture(t);
  reply.uncertain = true;
  const unknown = await run(args);
  assert.match(
    unknown.content[0].text,
    /^FAIL: VIDEO_SUBMIT_UNCERTAIN\nNEXT: Check provider task history/,
  );
  reply.uncertain = false;
  await run(args);
  assert.equal(requests.length, 1);
  reply.mp4 = Buffer.from("not an MP4");
  const failed = await run({ ...args, out: file("other.mp4") });
  assert.equal(failed.details.code, "BAD_VIDEO_DOWNLOAD");
  assert.equal(failed.details.taskId, "motion-2");
  reply.mp4 = mp4;
  const result = await run({
    action: "resume",
    type: "video",
    taskId: failed.details.taskId,
  });
  assert.deepEqual(bytes(result.details.path), mp4);
  assert.equal(requests.length, 2);
});

test("Seedance validates file paths and obtains consent before submission", async (t) => {
  const { args, run, file, cwd, ctx, network } = await videoFixture(t);
  writeFileSync(join(cwd, file("broken.png")), "invalid");
  for (const lastFrame of ["your_mods/Other/frame.png", file("broken.png")]) {
    const bad = await run({ ...args, lastFrame }).catch((e) => e);
    assert.ok(bad instanceof Error || !bad.details.ok);
  }
  assert.equal(ctx.ui.confirm.mock.callCount(), 0);
  ctx.ui.confirm = async () => false;
  const cancelled = await run(args);
  assert.equal(cancelled.details.ok, false);
  assert.equal(network.mock.callCount(), 0);
});

test("Seedance keeps the cached task independent of the exported MP4", async (t) => {
  const { args, run, requests, bytes, mp4, cwd, reply } = await videoFixture(t);
  const first = await run(args);
  rmSync(join(cwd, args.out));
  const second = await run(args);
  assert.equal(second.details.ok, true, second.content[0].text);
  assert.equal(requests.length, 2);
  assert.deepEqual(bytes(second.details.path), mp4);
  const restored = await run({
    action: "resume",
    type: "video",
    taskId: first.details.taskId,
  });
  assert.equal(restored.details.ok, true);
  assert.equal(requests.length, 2);
  reply.uncertain = true;
  await run(args);
  await run(args);
  assert.equal(requests.length, 3);
});

test("video download includes a reusable numbered PNG and one inline image", async (t) => {
  const { run, args, bytes, network } = await videoFixture(t);
  const result = await run(args);
  const { frameSheet, taskId } = result.details;
  assert.equal(frameSheet, args.out.replace(".mp4", ".frames.png"));
  const sheet = decodePng(bytes(frameSheet));
  assert.deepEqual([sheet.width, sheet.height], [1200, 880]);
  assert.match(result.content[0].text, /Source frames: 96 \(0–95\)/);
  assert.match(result.content[0].text, /Frame Sheet: 24 evenly sampled frames/);
  assert.match(
    result.content[0].text,
    /\[Frame Sheet\].*flight%20one.frames.png/,
  );
  assert.equal(result.content.length, 2);
  assert.equal(result.content[1].type, "image");
  assert.equal(result.content[1].data, bytes(frameSheet).toString("base64"));
  const cached = await run({ action: "resume", type: "video", taskId });
  assert.equal(cached.details.frameSheet, frameSheet);
  assert.match(cached.content[0].text, /Source frames: 96 \(0–95\)/);
  assert.equal(network.mock.callCount(), 3);
});

test("video animation uses an independent MP4, defaults to eight frames and keeps playback order", async (t) => {
  const { cwd, file, run, bytes } = await fixture(t, "process");
  t.mock.method(globalThis, "fetch", () => assert.fail("offline"));
  const source = file("clip #1.mp4"),
    out = file("move.png");
  writeFileSync(
    join(cwd, source),
    readFileSync(join(import.meta.dirname, "fixtures/battle-video.mp4")),
  );
  const req = { type: "video", action: "animate", source, out, trim: false };
  const first = await run(req);
  assert.ok(first.details.ok, first.content[0].text);
  assert.equal(first.details.ticksPerFrame, 6);
  assert.equal(first.details.duration, 0.8);
  assert.deepEqual(first.details.frames, [0, 12, 24, 36, 48, 59, 71, 83]);
  const sheet = decodePng(bytes(out));
  assert.deepEqual([sheet.width, sheet.height], [64, 512]);
  assert.ok(visibleColors(sheet).size <= 48);
  const mapped = await run({ ...req, palette: ["#204080"] });
  assert.deepEqual(visibleColors(decodePng(bytes(mapped.details.path))), new Set([0x204080ff]));
  const frames = [95, 12, 12, 0];
  const p = await run({ ...req, trim: true, frames, size: [48, 32], duration: 0.8 });
  assert.notEqual(p.details.path, out);
  assert.equal(p.details.ticksPerFrame, 12);
  assert.deepEqual(p.details.frames, frames);
  assert.match(p.content[0].text, /Source frames: 95, 12, 12, 0/);
  assert.match(p.content[0].text, /Bottom transparent margin: .* px\.\nFrame 0: \d+ px below the visible sprite\./);
  assert.match(p.content.at(-1).text, /Animation Art Card/);
  assert.match(p.content.at(-1).text, /Sprite Sheet PNG/);
  assert.match(p.content.at(-1).text, /\[Animation preview\]\(.*\.preview\.apng\)/);
  const html = bytes(p.details.card).toString();
  assert.ok(html.includes("clip%20%231.mp4"));
  assert.ok(html.includes('name="feedback"'));
  assert.doesNotMatch(html, /<script|data:video|download=/);
  const a = decodePng(bytes(p.details.path));
  assert.deepEqual([a.width, a.height], [p.details.width, p.details.height * 4]);
  const stride = a.width * p.details.height * 4;
  assert.deepEqual(
    a.rgba.subarray(stride, 2 * stride),
    a.rgba.subarray(2 * stride, 3 * stride),
  );
  const faster = await run({ ...req, trim: true, frames, size: [48, 32], duration: 0.4 });
  assert.equal(faster.details.ticksPerFrame, 6);
  assert.deepEqual(bytes(faster.details.path), bytes(p.details.path));
  await assert.rejects(run({ ...req, frames: [96] }), /INVALID_FRAMES/);
  const many = await run({ ...req, frames: Array(70).fill(2) });
  assert.equal(decodePng(bytes(many.details.path)).height, 70 * 64);
});

test("selecting a whole video once preserves all source frames, including the last", async (t) => {
  const { findVideoDecoder, decodeBattleVideo } =
    await import("../.pi/lib/battle-video-decode.ts");
  const decoder = await findVideoDecoder();
  const clip = join(import.meta.dirname, "fixtures/battle-video.mp4");
  const selected = await decodeBattleVideo(
    decoder,
    clip,
    undefined,
    96,
    "animation",
  );
  assert.deepEqual(
    selected.sampledFrames,
    Array.from({ length: 96 }, (_, i) => i),
  );
});

test("first_frame: the entire rectangular video canvas maps to the game PNG", async (t) => {
  const { cwd, file, run, bytes, png } = await fixture(t, "generate");
  const source = file("sword.png");
  writeFileSync(join(cwd, source), png(128, 128));
  const { details: d, content } = await run({
    type: "first_frame",
    action: "finish",
    source,
    out: file("actor.png"),
    size: [50, 39],
  });
  const video = decodePng(bytes(d.firstFrame));
  assert.deepEqual([video.width, video.height], [1120, 880]);
  assert.match(content[0].text, /1120 × 880/);
  const { subjectBounds, removeChromaKey } =
    await import("../.pi/lib/static-art.ts");
  removeChromaKey(video, d.chromaKey);
  const expected = subjectBounds([video]).map((x) => x / 10);
  const actual = subjectBounds([decodePng(bytes(d.path))]);
  assert.ok(actual.every((v, i) => Math.abs(v - expected[i]) <= 2));
  const html = bytes(d.card).toString();
  assert.ok(html.includes("1120 × 880"));
  assert.doesNotMatch(html, /download=/);
  assert.match(html, /name="feedback"/);
  assert.deepEqual([d.characterWidth, d.characterHeight], actual.slice(2));
});

test("video: selecting a different motion range preserves the same source frame",async t=>{
  const {cwd,file,call,bytes}=await fixture(t,"process");
  const source=file("clip.mp4");
  writeFileSync(join(cwd,source),readFileSync(join(import.meta.dirname,"fixtures/battle-video.mp4")));
  const run=async frames=>{
    const d=await call({action:"animate",type:"video",source,frames,trim:false,size:[96,64],out:file("compare.png")});
    const {rgba}=decodePng(bytes(d.path));
    return rgba.subarray(0,96*64*4)
  }
  const a=await run([0]), b=await run([0,36,60,90]);
  assert.ok(a.equals(b));
  const {subjectBounds}=await import("../.pi/lib/static-art.ts");
  const [x,,w]=subjectBounds([{width:96,height:64,rgba:a}]);
  assert.deepEqual([x,w],[38,20]);
});

test("preview shows every furniture state in input order without tile gaps", async (t) => {
  const { inspect, reference, cwd, png } = await fixture(t, "process");
  const sheet = decodePng(png(36, 36));
  for (let i = 0; i < 4; i++) {
    const start = 18 * (i % 2) + 36 * 18 * Math.floor(i / 2);
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++)
        sheet.rgba.writeUInt32BE((i + 1) * 0x10000ff, (start + x + 36 * y) * 4);
  }
  writeFileSync(join(cwd, reference), encodePng(sheet));
  for (const states of [
    [],
    ["Off", "On"],
    ["Low", "Medium", "High"],
    ["Locked", "Charging", "Open", "Empty"],
  ]) {
    const r = await inspect({
      type: "furniture",
      source: reference,
      tileSize: [1, 1],
      states,
    });
    assert.deepEqual(
      r.content.map((c) => c.type),
      ["text", "image", "text"],
    );
    const text = r.content[0].text;
    let last = -1;
    for (const state of states) {
      const next = text.indexOf(state, last + 1);
      assert.ok(next > last, text);
      last = next;
    }
    if (!states.length) assert.doesNotMatch(text, /States in/);
    const im = decodePng(Buffer.from(r.content[1].data, "base64"));
    const colors = new Set();
    for (let j = 0; j < im.rgba.length; j += 4)
      if (im.rgba[j + 3]) colors.add(im.rgba.readUInt32BE(j));
    assert.deepEqual(
      [...colors],
      Array.from({ length: states.length || 1 }, (_, i) => (i + 1) * 0x10000ff),
    );
    assert.match(r.content.at(-1).text, /Art Card.*Tile PNG/s);
    assert.ok(!("artPreview" in r.details));
  }
});

test("a long animated item wraps all frames in order and excludes gap rows", async (t) => {
  const { inspect, reference, cwd, png } = await fixture(t, "process");
  const sheet = decodePng(png(64, 66 * 64));
  for (let i = 0; i < 64; i++)
    sheet.rgba.fill(
      Buffer.from([i + 1, 0, 0, 255]),
      i * 66 * 64 * 4,
      (i * 66 + 64) * 64 * 4,
    );
  writeFileSync(join(cwd, reference), encodePng(sheet));
  const r = await inspect({
    type: "animated_item",
    source: reference,
    frames: 64,
    duration: 3.2,
  });
  assert.deepEqual(
    r.content.map((c) => c.type),
    ["text", "image", "text"],
  );
  const im = decodePng(Buffer.from(r.content[1].data, "base64"));
  assert.ok(im.width <= 1600 && im.height <= 1600);
  assert.match(r.content[0].text, /left to right.*top to bottom/i);
  const colors = new Set();
  for (let i = 0; i < im.rgba.length; i += 4)
    if (im.rgba[i + 3]) colors.add(im.rgba[i]);
  assert.deepEqual(
    [...colors],
    Array.from({ length: 64 }, (_, i) => i + 1),
  );
});

test("missing game textures show finished item and food sprites without simulated scenes", async (t) => {
  const { inspect, cwd, reference, png, file } = await fixture(t, "preview");
  const item = await inspect({ type: "item", source: reference });
  assert.match(
    item.content[0].text,
    /Game textures unavailable.*Finished item PNG at 16×/s,
  );
  const food = file("snack.png");
  writeFileSync(join(cwd, food), png(40, 126));
  const result = await inspect({ type: "food", source: food });
  assert.match(
    result.content[0].text,
    /Game textures unavailable.*Food sprites.*inventory and world, held, plated/s,
  );
  for (const r of [item, result]) {
    assert.deepEqual(
      r.content.map((c) => c.type),
      ["text", "image", "text"],
    );
    assert.match(r.content[2].text, /Art Card.*Finished PNG/s);
  }
});

test("large frame previews reduce all frames and report their actual pixel size", async () => {
  const { animationPreview } = await import("../.pi/lib/art-context.ts");
  const frames = Array.from({ length: 12 }, (_, i) => ({
    width: 640,
    height: 480,
    rgba: Buffer.alloc(640 * 480 * 4, Buffer.from([i, 0, 0, 255])),
  }));
  const [{ caption, image }] = animationPreview(frames, true);
  assert.match(caption, /Bottom transparent margin: 0 px\./);
  const im = decodePng(image);
  assert.ok(im.width <= 1600 && im.height <= 1600);
  assert.match(caption, /83%/);
  const [, w, h] = caption.match(
    /Reduced preview. Each frame is (\d+) × (\d+) px in this preview/,
  );
  assert.equal(Number(w), Math.floor((Number(h) * 4) / 3));
  assert.equal(im.rgba.readUInt32BE(4 * (Number(w) - 1)), 255);
  const colors = new Set();
  for (let i = 0; i < im.rgba.length; i += 4)
    if (im.rgba[i + 3]) colors.add(im.rgba[i]);
  assert.deepEqual(
    [...colors],
    frames.map((_, i) => i),
  );
});

test("a 1024 px item preview keeps its original pixels", async (t) => {
  const { cwd, inspect, reference, png } = await fixture(t, "preview");
  writeFileSync(join(cwd, reference), png(1024, 512));
  const result = await inspect({ type: "item", source: reference });
  const im = decodePng(Buffer.from(result.content[1].data, "base64"));
  assert.deepEqual([im.width, im.height], [1024, 512]);
  assert.match(result.content[0].text, /1×/);
  assert.doesNotMatch(result.content[0].text, /px zoom/);
});

test("Guide and character share a ground line and scale on a large stage", async () => {
  const { guideScene } = await import("../.pi/lib/item-stage.ts");
  const solid = (width, height, n) => ({
    width,
    height,
    rgba: Buffer.alloc(width * height * 4, Buffer.from([n, 0, 0, 255])),
  });
  const stage = {
    world: solid(112, 80, 1),
    groundY: 63,
    guide: solid(26, 46, 2),
  };
  const image = guideScene(stage, solid(164, 132, 3));
  const count = (row, value) =>
    image.rgba
      .subarray(row * image.width * 4, (row + 1) * image.width * 4)
      .filter((v, i) => !(i % 4) && v === value).length;
  const ground = image.height - 17;
  assert.equal(count(ground - 1, 2), 26);
  assert.equal(count(ground - 1, 3), 164);
  assert.equal(count(ground, 1), image.width);
  assert.equal(count(ground - 132, 3), 164);
  assert.equal(count(ground - 133, 3), 0);
});

test("preview zoom uses the complete layout with a shared 1600 px edge limit", async () => {
  const { previewScale, previewGrid, previewStrip } =
    await import("../.pi/lib/art-context.ts");
  for (const [w, h, expected] of [
    [16, 16, 16],
    [22, 22, 12],
    [48, 32, 8],
    [80, 72, 4],
    [112, 100, 3],
    [256, 256, 1],
    [512, 512, 1],
    [40, 1120, 1],
    [3200, 40, 0.5],
  ]) {
    assert.equal(previewScale(w, h), expected);
    assert.equal(previewScale(h, w), expected);
  }
  const frame = (width, height) => ({
    width,
    height,
    rgba: Buffer.alloc(width * height * 4),
  });
  const sheet = previewGrid(Array(4).fill(frame(32, 32)));
  assert.equal(sheet.zoom, "4×");
  const book = decodePng(sheet.image);
  assert.deepEqual([book.width, book.height], [264, 264]);
  assert.match(sheet.order, /left to right/);
  const big = previewGrid(Array(12).fill(frame(320, 240)));
  assert.equal(big.zoom, "1×");
  const dragon = previewGrid(Array(16).fill(frame(224, 152)));
  assert.equal(dragon.zoom, "1×");
  assert.deepEqual([dragon.w, dragon.h], [224, 152]);
  assert.equal(dragon.reduction, "");
  const edge = previewGrid(Array(4).fill(frame(800, 800)));
  assert.equal(edge.zoom, "1×");
  assert.equal(decodePng(edge.image).width, 1600);
  const wide = previewStrip([frame(1100, 80), frame(900, 80)]);
  assert.equal(wide.zoom, "80%");
  const image = decodePng(wide.image);
  assert.deepEqual([image.width, image.height], [1600, 64]);
});

test("animation margins use original pixels and skip empty frames", async (t) => {
  const { cwd, file, inspect } = await fixture(t, "preview");
  const source = file("walk.png");
  const rgba = Buffer.alloc(8 * 12 * 3 * 4);
  const preview = async () => {
    writeFileSync(join(cwd, source), encodePng({ width: 8, height: 36, rgba }));
    const result = await inspect({ type: "animation", source, frames: 3 });
    const card = readFileSync(join(cwd, result.details.card), "utf8");
    if (rgba[(6 * 8 + 1) * 4 + 3]) assert.match(card, /Bottom margin 2–5 px/);
    return result.content[0].text;
  };
  rgba[(6 * 8 + 1) * 4 + 3] = 255;
  rgba[((24 + 9) * 8 + 3) * 4 + 3] = 1;
  assert.match(await preview(), /Bottom transparent margin: 2–5 px\.\nFrame 0: 5 px below the visible sprite\./);
  rgba.fill(0, 0, 12 * 8 * 4);
  const caption = await preview();
  assert.match(caption, /Bottom transparent margin: 2 px\./);
  assert.doesNotMatch(caption, /Frame 0:/);
  rgba.fill(0);
  assert.doesNotMatch(await preview(), /Bottom transparent margin|Frame 0:/);
});

test("animation exports the first moving action with repeated poses, timing and a unique link", async (t) => {
  const { cwd, file, inspect, png, bytes } = await fixture(t, "preview");
  const source = file("fox #1.png");
  const sheet = decodePng(png(16, 48));
  for (let i = 0; i < 3; i++)
    sheet.rgba.fill(Buffer.from([40 * i, 0, 0, 255]), i * 1024, (i + 1) * 1024);
  writeFileSync(join(cwd, source), encodePng(sheet));
  const input = { type: "animation", source, frames: 3 };
  const order = [2, 2, 0, 1];
  const r = await inspect({
    ...input, actions: { Still: [0], Run: order, Jump: [1, 0] }, duration: 0.8,
  });
  assert.equal(r.details.animationPreview, file("fox #1.preview.apng"));
  assert.match(r.content[0].text, /APNG action: Run/);
  assert.match(r.content.at(-1).text, /\[Animation preview\]\(.*fox%20%231\.preview\.apng\)/);
  const apng = bytes(r.details.animationPreview);
  const { encodeApng } = await import("../.pi/lib/art-png.ts");
  const expected = (indexes, delay) => encodeApng(indexes.map(i => ({
    image: { width: 256, height: 256, rgba: Buffer.alloc(256 * 256 * 4, Buffer.from([40 * i, 0, 0, 255])) },
    delay,
  })), true);
  assert.deepEqual(apng, expected(order, [1, 5]));
  const next = await inspect(input);
  assert.notEqual(r.details.animationPreview, next.details.animationPreview);
  assert.deepEqual(bytes(next.details.animationPreview), expected([0, 1, 2], [1, 10]));
  assert.deepEqual(bytes(r.details.animationPreview), apng);
  assert.deepEqual(next.content[1], r.content[1]);
  const still = await inspect({ ...input, actions: { Idle: [0], Hit: [2] } });
  assert.ok(still.details.card);
  assert.equal(still.details.animationPreview, undefined);
  assert.doesNotMatch(still.content.filter(c => c.type === "text").map(c => c.text).join("\n"), /\.apng|APNG action/);
});

test("animation plays sheet actions but sends each source frame once in sheet order", async (t) => {
  const { cwd, ctx, file, inspect, png, bytes } = await fixture(t, "preview");
  const source = file("fox #1.png");
  const sheet = decodePng(png(24, 72));
  for (let i = 0; i < 3; i++)
    sheet.rgba.fill(
      Buffer.from([i + 1, 0, 0, 255]),
      i * 24 * 24 * 4,
      (i + 1) * 24 * 24 * 4,
    );
  const original = encodePng(sheet);
  writeFileSync(join(cwd, source), original);
  const input = { type: "animation", source, frames: 3 };
  const r = await inspect({
    ...input,
    actions: { "Walk & run": [2, 2, 1, 0], "\u8df3\u8dc3": [1] },
    duration: 0.8,
  });
  assert.deepEqual(
    r.content.map((c) => c.type),
    ["text", "image", "text"],
  );
  assert.match(
    r.content[0].text,
    /24 × 24.*Frames: 3.*Walk & run: 2, 2, 1, 0.*\u8df3\u8dc3: 1.*sprite sheet order/s,
  );
  assert.match(
    r.content[2].text,
    /Animation Art Card.*Sprite Sheet PNG.*fox%20%231.png/s,
  );
  const preview = decodePng(Buffer.from(r.content[1].data, "base64"));
  const colors = new Set();
  for (let i = 0; i < preview.rgba.length; i += 4)
    if (preview.rgba[i + 3]) colors.add(preview.rgba[i]);
  assert.deepEqual([...colors], [1, 2, 3]);
  const html = bytes(r.details.card).toString();
  assert.match(html, /Walk &amp; run/);
  assert.match(html, /0.8s/);
  assert.equal(html.split(original.toString("base64")).length, 2);
  assert.doesNotMatch(html, /<video|<script|Source video|#Source frame/);
  assert.match(html, /name="feedback"/);
  const plain = await inspect(input);
  assert.notEqual(plain.details.card, r.details.card);
  assert.equal(bytes(r.details.card).toString(), html);
  assert.deepEqual(bytes(source), original);
  assert.match(bytes(plain.details.card).toString(), /0.3s/);
  const cache = ".preview/terraria-assets-v1";
  mkdirSync(join(cwd, cache), { recursive: true });
  const vanilla = cache + "/NPC_46_Bunny_0a12b345.png";
  writeFileSync(join(cwd, vanilla), original);
  const ref = await inspect({ ...input, source: vanilla });
  assert.match(ref.details.card, /^your_mods\/Star\/\.preview\//);
  assert.equal(ref.details.path, vanilla);
  const parent = mkdtempSync(join(tmpdir(), "art-alias-"));
  t.after(() => rmSync(parent, { recursive: true, force: true }));
  const alias = join(parent, "workspace");
  symlinkSync(cwd, alias, "junction");
  ctx.cwd = alias;
  const resolved = await inspect({ ...input, source: join(alias, vanilla) });
  assert.equal(resolved.details.path, vanilla);
  ctx.cwd = cwd;
  for (const bad of [
    { frames: undefined },
    { frames: 5 },
    { actions: { Run: [3] } },
    { actions: { Run: [] } },
  ])
    await assert.rejects(inspect({ ...input, ...bad }), /INVALID_/);
});

test("furniture saves the exact inline PNG outside src and preserves previous outputs", async (t) => {
  const { cwd, file, inspect, png, bytes } = await fixture(t, "preview");
  const source = "your_mods/Star/src/Star/seat.png";
  mkdirSync(join(cwd, "your_mods/Star/src/Star"), { recursive: true });
  writeFileSync(join(cwd, source), png(18, 18));
  const request = { type: "furniture", source, tileSize: [1, 1] };
  const r = await inspect(request);
  assert.equal(r.details.preview, file("seat.preview.png"));
  assert.deepEqual(
    bytes(r.details.preview),
    Buffer.from(r.content[1].data, "base64"),
  );
  assert.match(
    r.content[2].text,
    /Preview PNG.*seat.preview.png.*Furniture Art Card.*Tile PNG/s,
  );
  const next = await inspect(request);
  assert.notEqual(r.details.preview, next.details.preview);
  assert.equal(
    next.details.preview,
    next.details.card.replace(".modpage.html", ".preview.png"),
  );
  assert.deepEqual(bytes(r.details.preview), bytes(next.details.preview));
  assert.deepEqual(readdirSync(join(cwd, "your_mods/Star/src/Star")), [
    "seat.png",
  ]);
});

test("image preview reads a local attachment before binding and saves original bytes after binding", async t => {
  const { cwd, ctx, inspect, file, bytes, png } = await fixture(t, "preview");
  const temp = mkdtempSync(join(tmpdir(), "player images "));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const source = join(temp, "my fox.png"), out = file("player_fox.png");
  const data = png(72, 2548);
  writeFileSync(source, data);
  const entries = ctx.sessionManager.getEntries;
  ctx.sessionManager.getEntries = () => [];
  const before = readdirSync(cwd, { recursive: true });
  const local = join(cwd, "player.png");
  writeFileSync(local, data);
  const view = await inspect({ type: "image", source });
  assert.deepEqual((await inspect({ type: "image", source: local })).content[1], view.content[1]);
  rmSync(local);
  assert.equal(view.details.path, source);
  assert.match(view.content[0].text, /72 × 2548.*78%.*57 × 2000/s);
  assert.doesNotMatch(view.content[0].text, /Saved original|Art Card/);
  assert.equal((await inspect({ type: "image", source, out })).details.code, "NO_BOUND_MOD");
  assert.deepEqual(readdirSync(cwd, { recursive: true }), before);
  ctx.sessionManager.getEntries = entries;
  const saved = await inspect({ type: "image", source, out });
  assert.equal(saved.details.path, out);
  assert.ok(saved.content[0].text.includes("Image: " + source));
  assert.ok(saved.content[0].text.includes("Saved original PNG: " + out));
  assert.deepEqual(saved.content[1], view.content[1]);
  assert.deepEqual(bytes(out), data);
  assert.deepEqual(readFileSync(source), data);
  assert.equal(readdirSync(cwd, { recursive: true }).length, before.length + 1);
  rmSync(source);
  assert.deepEqual((await inspect({ type: "image", source: out })).content[1], view.content[1]);
});

test("specialized previews explain how to recover from image-only out without writing a file", async t => {
  const { cwd, file, inspect, reference } = await fixture(t, "preview");
  const before = readdirSync(cwd, { recursive: true });
  for (const type of ["furniture", "block", "grass", "wall"]) {
    await assert.rejects(
      inspect({ type, source: reference, out: file("copy.png") }),
      /^Error: INVALID_ACTION: .*type=image.*out.*Remove out and retry.*automatically save.*PNG/s,
    );
  }
  assert.deepEqual(readdirSync(cwd, { recursive: true }), before);
});

test("image out preserves existing files and stays in the bound project", async t => {
  const { cwd, inspect, file, bytes, reference, png } = await fixture(t, "preview");
  const out = file("taken.png");
  writeFileSync(join(cwd, out), "existing");
  const r = await inspect({ type: "image", source: reference, out });
  assert.match(r.details.path, /taken_[\da-f-]+\.png$/);
  assert.ok(r.content[0].text.includes("Saved original PNG: " + r.details.path));
  assert.ok(r.content[0].text.includes("NOTE: OUTPUT_CONFLICT. Renamed to " + r.details.path));
  assert.equal(bytes(out).toString(), "existing");
  assert.deepEqual(bytes(r.details.path), bytes(reference));
  for (const bad of [join(cwd, "other.png"), "your_mods/Other/test.png", file("../bad.png"), file("bad.jpg")])
    await assert.rejects(inspect({ type: "image", source: reference, out: bad }), /INVALID_PATH/);
  await assert.rejects(inspect({ type: "item", source: reference, out }), /INVALID/);
  const bad = file("broken.png");
  writeFileSync(join(cwd, bad), "broken");
  await assert.rejects(inspect({ type: "image", source: bad, out: file("unused.png") }), /PNG/);
  assert.ok(!readdirSync(join(cwd, file(""))).includes("unused.png"));
  assert.deepEqual(bytes(reference), png(16, 16));
});

function installGuideStage(cwd, png) {
  const cache = join(cwd, ".preview/terraria-assets-v1");
  mkdirSync(cache, { recursive: true });
  mkdirSync(join(cwd, "tools"));
  writeFileSync(join(cache, "Stage_12345678.png"), png(256, 128));
  writeFileSync(join(cache, "NPC_22_12345678.png"), png(40, 56));
  writeFileSync(join(cwd, "tools/find-game-asset-worker.ts"), `
    import { workerData, parentPort } from "node:worker_threads";
    import { join } from "node:path";
    import { writeFileSync } from "node:fs";
    import { randomUUID } from "node:crypto";
    const dir = join(workerData.cwd, ".preview/terraria-assets-v1");
    const manifest = join(dir, randomUUID() + ".json");
    const items = workerData.params.keys.map(key => ({
      png: join(dir, (key === "Images/NPC_22" ? "NPC_22" : "Stage") + "_12345678.png")
    }));
    writeFileSync(manifest, JSON.stringify({items}));
    parentPort.postMessage({manifest, success: items.length});
  `);
}

test("furniture uses vanilla draw heights and selects the requested style on full and cropped sheets", async t => {
  const { cwd, file, inspect, png, bytes } = await fixture(t, "preview");
  installGuideStage(cwd, png);
  const source = file("bench.png");
  const sheet = decodePng(png(1584, 20));
  for (let y = 0; y < 18; y++)
    for (let x = 0; x < 36; x++)
      sheet.rgba.writeUInt32BE(y >= 16 ? 0xfa1234ff : 0xabcdefff, 4 * (y * 1584 + 31 * 36 + x));
  writeFileSync(join(cwd, source), encodePng(sheet));
  const req = { type: "furniture", source, itemId: 3909, onGround: true };
  const full = await inspect(req);
  assert.deepEqual(full.content.map(c => c.type), ["text", "image", "text", "image", "text"]);
  assert.match(full.content[0].text, /Tiles_18.*style 31.*2 × 1 tiles.*32 × 18 px.*margin: 0 px.*15×/s);
  const preview = decodePng(bytes(full.details.preview));
  assert.equal(preview.rgba.readUInt32BE(0), 0xabcdefff);
  assert.equal(preview.rgba.readUInt32BE(preview.rgba.length - 4), 0xfa1234ff);
  assert.ok(bytes(full.details.preview).equals(Buffer.from(full.content[1].data, "base64")));
  const card = bytes(full.details.card).toString();
  assert.match(card, /width="32" height="18"/);
  const cut = Buffer.concat(Array.from({ length: 18 }, (_, y) => {
    const i = (y * 1584 + 31 * 36) * 4;
    return sheet.rgba.subarray(i, i + 36 * 4);
  }));
  writeFileSync(join(cwd, source), encodePng({ width: 36, height: 18, rgba: cut }));
  const crop = await inspect(req);
  assert.ok(crop.content[1].data === full.content[1].data);
  const copy = await inspect({ type: "furniture", source, layoutKey: "Images/Tiles_18" });
  assert.ok(copy.content[1].data === full.content[1].data);
  assert.equal(copy.content.length, 3);
});

test("extracted chairs keep the extra bottom rows and unknown furniture shows the complete sheet", async t => {
  const { cwd, inspect, png, bytes } = await fixture(t, "preview");
  mkdirSync(join(cwd, ".preview/terraria-assets-v1"), { recursive: true });
  const source = ".preview/terraria-assets-v1/Tiles_15_12345678.png";
  writeFileSync(join(cwd, source), png(36, 40));
  const r = await inspect({ type: "furniture", source: join(cwd, source), onGround: true });
  assert.match(r.content[0].text, /PlaceLeft.*16 × 34 px/s);
  assert.match(r.content.at(-1).text, /Guide comparison is unavailable/);
  assert.match(r.details.card, /^your_mods\/Star\/.preview\//);
  assert.equal(decodePng(bytes(r.details.preview)).height, 34 * 16);
  const fallback = await inspect({ type: "furniture", source, layoutKey: "Images/Tiles_99999" });
  assert.match(fallback.content[0].text, /Furniture layout unavailable/);
  assert.equal(fallback.details.card, undefined);
});

test("furniture direction selects the actual alternate on full and single-style sheets", async t => {
  const { cwd, file, inspect, png, bytes } = await fixture(t, "preview");
  installGuideStage(cwd, png);
  const source = ".preview/terraria-assets-v1/Tiles_15_12345678.png";
  const sheet = decodePng(png(36, 120));
  // Mark the right-facing chair's top left and the extra bottom row of style 2.
  sheet.rgba.writeUInt32BE(0xff0055ff, 18 * 4);
  sheet.rgba.writeUInt32BE(0x77bb11ff, (115 * 36 + 33) * 4);
  writeFileSync(join(cwd, source), encodePng(sheet));
  const req = { type: "furniture", source, onGround: true };
  const left = await inspect({ ...req, direction: "PlaceLeft" });
  const right = await inspect({ ...req, direction: "PlaceRight" });
  const view = r => decodePng(bytes(r.details.preview)).rgba;
  assert.equal(view(left).readUInt32BE(0), 0x204080ff);
  assert.equal(view(right).readUInt32BE(0), 0xff0055ff);
  assert.match(right.content[0].text, /PlaceRight.*16 × 34 px/s);
  assert.notEqual(left.content[3].data, right.content[3].data);
  assert.deepEqual((await inspect({ type: "furniture", source })).content[1], left.content[1]);

  const styled = { type: "furniture", itemId: 628, direction: "PlaceRight" };
  const full = await inspect({ ...styled, source });
  const pixels = view(full);
  assert.equal(pixels.readUInt32BE(pixels.length - 4), 0x77bb11ff);
  const cut = file("chair.png");
  writeFileSync(join(cwd, cut), encodePng({ width: 36, height: 40, rgba: sheet.rgba.subarray(80 * 36 * 4) }));
  const cropped = await inspect({ ...styled, source: cut });
  assert.deepEqual(cropped.content[1], full.content[1]);
  const copy = { type: "furniture", source: cut, direction: "PlaceRight" };
  assert.deepEqual((await inspect({ ...copy, layoutKey: "Images/Tiles_15" })).content[1], full.content[1]);
  const unsupported = await inspect({ ...copy, layoutKey: "Images/Tiles_18" });
  assert.match(unsupported.content[0].text, /Furniture layout unavailable/);
  assert.equal(unsupported.details.card, undefined);
  const custom = { type: "furniture", source: cut, tileSize: [1, 2], states: ["A", "B"] };
  const states = await inspect(custom);
  assert.deepEqual((await inspect({ ...custom, direction: "PlaceRight" })).content[1], states.content[1]);
});

test("custom furniture shares the assembled states between card and previews, keeping the standalone PNG clean", async t => {
  const { cwd, inspect, file, png, bytes } = await fixture(t, "preview");
  installGuideStage(cwd, png);
  const source = file("cabinet.png");
  const sheet = decodePng(png(72, 18));
  sheet.rgba.fill(0, 72 * 14 * 4);
  writeFileSync(join(cwd, source), encodePng(sheet));
  const req = { type: "furniture", source, tileSize: [2, 1], states: ["Off", "On"] };
  const plain = await inspect(req);
  const r = await inspect({ ...req, onGround: true });
  assert.match(r.content[0].text, /2 columns × 1 row\n.*margin \(state 1\): 2 px.*1\. Off.*2\. On/s);
  assert.match(r.content[2].text, /Right: state 1/);
  assert.deepEqual(bytes(r.details.preview), bytes(plain.details.preview));
  assert.equal((bytes(r.details.card).toString().match(/name="state"/g) ?? []).length, 2);
  assert.notEqual(bytes(r.details.card).toString(), bytes(plain.details.card).toString());
});

test("animation ground comparison keeps frame zero unmirrored and skips an empty first frame", async t => {
  const { cwd, file, inspect, png, bytes } = await fixture(t, "preview");
  installGuideStage(cwd, png);
  const source = file("walk.png");
  const sheet = decodePng(png(20, 80));
  sheet.rgba.fill(0, 0, 20 * 40 * 4);
  sheet.rgba.writeUInt32BE(0xff0000ff, (20 * 27 + 5) * 4);
  sheet.rgba.writeUInt32BE(0x00ff00ff, (20 * 27 + 6) * 4);
  // The semi-transparent left edge must be included by both ground previews.
  sheet.rgba.writeUInt32BE(0xffff0080, (20 * 27 + 4) * 4);
  const original = encodePng(sheet);
  writeFileSync(join(cwd, source), original);
  const request = { type: "animation", source, frames: 2, actions: { Run: [1, 0] } };
  const r = await inspect(request);
  assert.deepEqual(r.content.map(c => c.type), ["text", "image", "text", "image", "text"]);
  assert.match(r.content[0].text, /Frame 0: 12 px.*Image 1: All frames/s);
  assert.match(r.content[2].text, /Image 2: Ground comparison at 3× zoom.*frame 0 without mirroring/s);
  const ground = await inspect({ type: "animation", source, frames: 2, frame: 0, onGround: true });
  assert.ok(ground.content[1].data === r.content[3].data, "Ground previews differ");
  assert.equal(ground.details.card, undefined);
  const air = await inspect({ ...request, onGround: false });
  assert.deepEqual(air.content.map(c => c.type), ["text", "image", "text"]);
  assert.ok(air.content[1].data === r.content[1].data);
  assert.doesNotMatch(bytes(air.details.card).toString(), /class="ground"/);
  assert.deepEqual(bytes(air.details.animationPreview), bytes(r.details.animationPreview));
  const im = decodePng(Buffer.from(r.content[3].data, "base64"));
  const red = im.rgba.indexOf(Buffer.from([255,0,0,255]));
  assert.ok(red >= 0);
  assert.equal(im.rgba.readUInt32BE(red + 3 * 4), 0x00ff00ff);
  assert.equal(Math.floor(red / 4 / im.width), (56 + 14 - 1) * 3);
  assert.match(r.content[4].text, /Animation Art Card.*Sprite Sheet PNG/s);
  assert.deepEqual(bytes(source), original);
  sheet.rgba.fill(0, 0, 20 * 40 * 4);
  writeFileSync(join(cwd, source), encodePng(sheet));
  const blank = await inspect(request);
  assert.deepEqual(blank.content.map(c => c.type), ["text", "image", "text"]);
  assert.doesNotMatch(blank.content[0].text, /Image 1:/);
});

test("animation with frame preserves facing and reads attachments without binding", async t => {
  const { cwd, ctx, inspect, png } = await fixture(t, "preview");
  installGuideStage(cwd, png);
  ctx.sessionManager.getEntries = () => [];
  const temp = mkdtempSync(join(tmpdir(), "player ground "));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const source = join(temp, "walk.png");
  const rgba = Buffer.alloc(16 * 32 * 4);
  rgba.writeUInt32BE(0xff0000ff, (16 * (16 + 7) + 5) * 4);
  rgba.writeUInt32BE(0x00ff00ff, (16 * (16 + 7) + 6) * 4);
  rgba.writeUInt32BE(0xffff0080, (16 * (16 + 8) + 6) * 4);
  const original = encodePng({ width: 16, height: 32, rgba });
  writeFileSync(source, original);
  const before = readdirSync(cwd, { recursive: true });
  const req = { type: "animation", source, frames: 2, frame: 0 };
  const result = await inspect({ ...req, frame: 1 });
  assert.deepEqual(result.content.map(c => c.type), ["text", "image"]);
  assert.match(result.content[0].text, /Frame index: 1.*Frame count: 2.*Frame size: 16 × 16 px.*Visible size: 2 × 2 px.*Bottom transparent margin: 7 px.*at 3× zoom/s);
  assert.doesNotMatch(result.content[0].text, /Art Card|modpage/);
  const im = decodePng(Buffer.from(result.content[1].data, "base64"));
  const red = im.rgba.indexOf(Buffer.from([255,0,0,255]));
  assert.ok(red >= 0);
  assert.equal(im.rgba.readUInt32BE(red + 12), 0x00ff00ff);
  assert.equal(Math.floor(red / 4 / im.width), (56 + 14 - 2) * 3);
  const blank = await inspect(req);
  assert.match(blank.content[0].text, /Frame index: 0.*no visible pixels/s);
  assert.doesNotMatch(blank.content[0].text, /Visible size|Bottom transparent/);
  const plain = await inspect({ ...req, frame: 1, onGround: false });
  assert.doesNotMatch(plain.content[0].text, /Guide|Art Card/);
  assert.equal(plain.details.bottomMargin, 7);
  const single = await inspect({ type: "animation", source, frame: 0, onGround: true });
  assert.equal(single.details.height, 32);
  assert.equal(single.details.bottomMargin, 7);
  assert.deepEqual(readFileSync(source), original);
  assert.deepEqual(readdirSync(cwd, { recursive: true }), before);
});

test("animation frame works on a single PNG without game assets and rejects invalid selections", async t => {
  const { cwd, file, inspect, png } = await fixture(t, "preview");
  const source = file("single.png"), req = {type: "animation", frame: 0, source};
  writeFileSync(join(cwd, source), png(3200, 40));
  const before = readdirSync(cwd, { recursive: true });
  const result = await inspect(req);
  assert.match(result.content[0].text, /Frame index: 0.*Frame count: 1.*Visible size: 3200 × 40 px.*margin: 0 px.*Guide comparison is unavailable.*50%/s);
  const im = decodePng(Buffer.from(result.content[1].data, "base64"));
  assert.deepEqual([im.width, im.height], [1600, 20]);
  for (const bad of [{frame:1},{frame:-1},{frame:0.5},{frames:0},{frames:3},{frames:2.5},{out:file("copy.png")}])
    await assert.rejects(inspect({...req,...bad}), /INVALID/);
  assert.deepEqual(readdirSync(cwd, {recursive:true}), before);
});

test("video keeps working canvases on request and reports only the final cropped geometry", async t => {
  const {cwd, file, bytes, run} = await fixture(t, "process");
  const source = file("motion.mp4");
  writeFileSync(join(cwd, source),readFileSync(join(import.meta.dirname,"fixtures/battle-video.mp4")));
  const req = {action:"animate", type:"video", source, size:[96,64], frames:[0,0], out:file("motion.png")};
  const full = await run({...req, trim:false});
  const done = await run(req);
  const sheet = decodePng(bytes(done.details.path));
  assert.equal(sheet.width,20);
  assert.ok(sheet.height < 128);
  assert.deepEqual([done.details.width,done.details.height],[sheet.width,sheet.height/2]);
  assert.equal(full.details.width,96);
  assert.equal(full.details.height,64);
  assert.match(full.content[0].text,/Animation canvas: 96 × 64 px/);
  assert.doesNotMatch(full.content[0].text,/Bottom transparent margin/);
  assert.match(bytes(full.details.card).toString(),/Animation canvas · Untrimmed/);
  assert.match(done.content[0].text,new RegExp("Frame size: 20 × "+sheet.height/2+" px"));
  assert.match(done.content[0].text,/Bottom transparent margin: 0 px/);
  assert.match(bytes(done.details.card).toString(),/Bottom margin 0 px/);
  assert.deepEqual(bytes((await run({...req,trim:true})).details.path),bytes(done.details.path));
});

test("animation card keeps one ground reference and reports loop FPS for each action", async t => {
  const { cwd, file, inspect, bytes } = await fixture(t, "preview");
  const source = file("stride.png");
  const rgba = Buffer.alloc(12 * 16 * 16 * 4);
  for (let i = 0; i < 16; i++)
    rgba[((16 * i + (i ? 13 : 10)) * 12 + 6) * 4 + 3] = 255;
  writeFileSync(join(cwd, source), encodePng({width:12, height:256, rgba}));
  const card = async params => {
    const r = await inspect({type:"animation",source,frames:16,...params});
    assert.match(r.content[0].text, /Bottom transparent margin: 2–5 px/);
    return bytes(r.details.card).toString();
  };
  const normal = await card({});
  assert.match(normal, /1\.6 s · 10 FPS/);
  assert.match(normal, /--baseline:5px/);
  assert.match(normal, /--baseline:40px/);
  const fast = await card({duration:0.1});
  assert.match(fast, /0\.1 s · 160 FPS/);
  assert.match(fast, /calc\(0\.1s \* var\(--rate\)\)/);
  const multi = await card({duration:0.8, actions:{Walk:[0,1,2,3],Hit:[4,4,5,6,7,8]}});
  assert.match(multi, /0\.8 s · 5 FPS/);
  assert.match(multi, /0\.8 s · 7\.5 FPS/);
});

test("per-frame outline isolates adjacent poses, including item gaps and food states", async (t) => {
  const { reference, call, bytes, file, cwd, png } = await fixture(t, "process");
  const sample = decodePng(png(12, 36));
  const read = (im, row) => im.rgba[(row * 12 + 6) * 4];
  writeFileSync(join(cwd, reference), encodePng(sample));
  for (const [params, top, last, gaps] of [
    [{ frames: 3 }, [0, 12, 24], [11, 23, 35], []],
    [{ frames: 3, type: "animated_item" }, [0, 12, 24], [9, 21, 33], [10, 11, 22, 23, 34, 35]],
    [{ type: "food" }, [0, 12, 24], [9, 23, 35], [10, 11]],
  ]) {
    const r = await call({
      action: "outline",
      outline: "uniform",
      source: reference,
      out: file("framed.png"),
      ...params,
    });
    const im = decodePng(bytes(r.path));
    for (const y of [...top, ...last]) assert.ok(read(im, y) < 32, JSON.stringify([params, y]));
    for (const y of [...gaps, 4, 17, 29]) assert.equal(read(im, y), 32);
    assert.deepEqual(bytes(reference), encodePng(sample));
  }
  await assert.rejects(
    call({ action: "outline", frames: [1, 2], source: reference, out: file("bad.png") }),
    /INVALID_FRAME_COUNT/,
  );
});

test("pixelate and outline with a vanilla layout keep every gap byte", async (t) => {
  const { cwd, reference, call, file, bytes, png } = await fixture(t, "process");
  mkdirSync(join(cwd, "docs/game-data"), { recursive: true });
  const key = "Images/Item_75";
  writeFileSync(
    join(cwd, "docs/game-data/asset-frames.tsv"),
    "key\tx\ty\twidth\theight\tframeCount\tframeWidth\tframeHeight\tstrideY\n" +
      key +
      "\t0\t0\t22\t24\t8\t22\t24\t26\n",
  );
  const sheet = decodePng(png(22, 208));
  for (let i = 0; i < 8; i++) {
    sheet.rgba[4 * (i * 26 * 22 + 1)] = 199;
    sheet.rgba[4 * ((i * 26 + 25) * 22 + 1)] = 133;
  }
  writeFileSync(join(cwd, reference), encodePng(sheet));
  for (const action of ["outline", "pixelate"]) {
    const result = await call({ action, source: reference, key, out: file(action + ".png") });
    const im = decodePng(bytes(result.path));
    for (let i = 0; i < 8; i++) {
      const start = (i * 26 + 24) * 22 * 4;
      assert.deepEqual(im.rgba.subarray(start, start + 176), sheet.rgba.subarray(start, start + 176));
      assert.notEqual(im.rgba[i * 26 * 22 * 4 + 4], 199);
    }
  }
  writeFileSync(join(cwd, reference), png(22, 224));
  await assert.rejects(
    call({ action: "outline", source: reference, key, out: file("bad.png") }),
    /SHEET_LAYOUT_MISMATCH/,
  );
});

test("an animated item reports a grid problem once, not once per frame", async (t) => {
  const { inspect, cwd, png, reference } = await fixture(t, "process");
  const input = decodePng(png(12, 24));
  for (let n = 0; n < 2; n++) {
    if (n) input.rgba[12 * 4 * 12 * n] = 41 + n;
    input.rgba.fill(0, (12 * n + 10) * 12 * 4, (12 * n + 12) * 12 * 4);
  }
  writeFileSync(join(cwd, reference), encodePng(input));
  const result = await inspect({ type: "animated_item", source: reference, frames: 2, duration: 0.5 });
  const text = result.content.map((c) => c.text).join(" ");
  assert.doesNotMatch(text, /PASS|Logical pixel grid mismatch/);
  assert.equal(text.match(/WARN:/g)?.length, 1);
  assert.ok(result.details.card);
});

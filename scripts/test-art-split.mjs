import assert from "node:assert/strict";
import test from "node:test";
import {
  mkdtempSync,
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
  const bytes = (path) => readFileSync(join(cwd, path));
  return { cwd, ctx, file, reference, call, run, png, bytes };
}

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
    const plain = await run(request);
    assert.equal(plain.content.length, 1);
    assert.equal(plain.details.card, undefined);
    assert.equal(plain.details.preview, undefined);
    assert.match(plain.content[0].text, /^PASS\nPNG: .*star\.png/);
    assert.deepEqual(readdirSync(join(cwd, file(""))).sort(), [
      "ref.png",
      "star.png",
    ]);
    const item = await run({ ...request, preview: "item" });
    const png = item.details.output ?? item.details.path;
    assert.notEqual(png, request.out);
    assert.deepEqual(bytes(png), bytes(request.out));
    assert.equal(item.details.card, png.replace(/\.png$/, ".modpage.html"));
    assert.equal(item.content.length, 1);
    assert.ok(
      item.content[0].text.includes("[Art Card](" + item.details.card + ")"),
    );
    assert.ok(item.content[0].text.includes("[Finished PNG](" + png + ")"));
    assert.doesNotMatch(
      item.content[0].text,
      /Send |Show |preview\.png|comparison\.png/,
    );
    const html = bytes(item.details.card).toString();
    assert.ok(html.includes(bytes(png).toString("base64")));
    if (action === "animate") {
      assert.match(item.content[0].text, /Frames: 6\nTicks per frame: 10/);
      assert.match(html, /loop/);
    }
    assert.equal(readdirSync(join(cwd, file(""))).length, 4);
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
    preview: "item",
  };
  const result = await call(params);
  assert.equal(result.path, target);
  assert.equal(bytes(previous).toString(), "prior card");
  assert.match(result.card, /\.preview\/Item_75_[\da-f-]{36}\.modpage\.html$/);
  assert.deepEqual(
    readdirSync(join(cwd, "your_mods/Star/src/Star/Items")),
    ["Item_75.png"],
  );
});

test("preview publishes only the card and links the existing PNG", async (t) => {
  const { cwd, ctx, file, run, bytes, png } = await fixture(t, "process");
  t.mock.method(globalThis, "fetch", () => assert.fail("network"));
  const source = "your_mods/Star/src/Star/Red (A)#1.png";
  const original = png(22, 30);
  mkdirSync(join(cwd, "your_mods/Star/src/Star"), { recursive: true });
  writeFileSync(join(cwd, source), original);
  const input = { action: "preview", source, preview: "item" };
  const { details, content } = await run(input);
  assert.equal(details.path, source);
  assert.equal(details.card, file("Red (A)#1.modpage.html"));
  assert.deepEqual(content, [
    {
      type: "text",
      text: "PASS\n[Art Card](your_mods/Star/.preview/Red%20%28A%29%231.modpage.html)\n\n[Finished PNG](your_mods/Star/src/Star/Red%20%28A%29%231.png)",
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
  await assert.rejects(
    run({ ...input, preview: undefined }),
    /INVALID_PREVIEW/,
  );
  for (const action of ["recolor", "animate"])
    await assert.rejects(run({ action, source }), /INVALID_PATH/);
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
    type: "image",
    preview: "item",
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
    action: "finish", type: "image", source: first.raw,
    palette: blue, out: file("remapped.png"),
  });
  assert.equal(color(remapped.path), "204080ff");
  const item = await call({
    ...args, preview: "item", out: file("item.png"), palette: blue,
  });
  const tinted = JSON.parse(network.mock.calls[1].arguments[1].body);
  assert.equal(tinted.image.length, 1);
  assert.equal(tinted.prompt, args.prompt + " Use this color palette: #204080.");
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
  await assert.rejects(call({ ...args, preview: "item" }), /INVALID_PREVIEW/);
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
  const { cwd, reference, call, file, png, bytes } = await fixture(t, "generate");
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
      action: "generate", type: "image", reference, playerRef,
      palette: colors, prompt: "Star", out: file("star" + requests.length + ".png"),
    });
    assert.ok(result.ok, JSON.stringify(result));
    const body = requests.at(-1);
    assert.equal(body.image.length, 2);
    assert.equal(body.image[1], "data:image/png;base64," + bytes(playerRef).toString("base64"));
    assert.equal(
      body.prompt,
      "Star Use image 2 as the primary design reference." +
        (colors ? " Use this color palette: #ff0000, #204080." : ""),
    );
    assert.deepEqual(JSON.parse(bytes(result.request)).references, ["style.png", "identity.png"]);
  }
});

test("a static image fits edge content into the native grid on generation and finish", async (t) => {
  const { cwd, reference, call, file, bytes } = await fixture(t, "generate");
  useArkImageCredential(t, cwd);
  // The response has a different canvas and a wide subject touching the right edge.
  const width = 91, height = 57;
  const rgba = Buffer.alloc(width * height * 4);
  for (let y = 2; y < 18; y++)
    rgba.fill(Buffer.from([255, 80, 0, 255]), (y * width + 59) * 4, (y + 1) * width * 4);
  const raw = encodePng({ width, height, rgba });
  const post = t.mock.method(globalThis, "fetch", async () => arkPngResponse(raw));
  const first = await call({
    action: "generate", type: "image", prompt: "Flame", reference, out: file("flame.png"),
  });
  assert.ok(first.ok, JSON.stringify(first));
  assert.deepEqual(bytes(first.raw), raw);
  const again = await call({
    action: "finish", type: "image", source: first.raw, out: file("again.png"),
  });
  assert.deepEqual(bytes(again.path), bytes(first.path));
  assert.equal(post.mock.callCount(), 1);
  const result = decodePng(bytes(first.path));
  assert.deepEqual([result.width, result.height], [16, 16]);
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++)
      assert.equal(result.rgba[4 * (16 * y + x) + 3], y >= 4 && y < 12 ? 255 : 0);
});

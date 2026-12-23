import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { cpSync, mkdtempSync, symlinkSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { gzipSync } from "node:zlib";
import register from "../.pi/extensions/view-world.ts";
import { decodePng, encodePng } from "../.pi/lib/art-png.ts";
import { readWld, writeWld } from "../tools/world/codec.mjs";
import { viewWorld } from "../tools/world/view.ts";
import { fixtureWorld, height, seed, width } from "./fixtures/world.mjs";

const world = "your_mods/test/world/project.world.json";
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");

async function setup(t) {
  const root = mkdtempSync(join(tmpdir(), "view-world-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const worldDir = join(root, "your_mods", "test", "world");
  const working = join(worldDir, "working");
  mkdirSync(working, { recursive: true });

  const original = fixtureWorld();
  const workingWorld = await readWld(original);
  const tiles = workingWorld.worldTiles.tiles;
  tiles.blockId[tiles.index(0, 0)] = 2; // Replace dirt with grass in the working copy.
  const wld = writeWld(workingWorld);
  const twld = gzipSync(Buffer.from("0a000000", "hex"));
  const manifest = {
    version: 1, width, height, seed,
    working: { wld: "working/world.wld", twld: "working/world.twld" },
    hashes: { wld: hash(original), twld: hash(twld) },
    workingHashes: { wld: hash(wld), twld: hash(twld) },
  };
  writeFileSync(join(working, "world.wld"), wld);
  writeFileSync(join(working, "world.twld"), twld);
  writeFileSync(join(worldDir, "project.world.json"), JSON.stringify(manifest));
  return { root, working, worldDir };
}

function bounds({ x, y, width, height }) {
  return { x, y, width, height };
}

test("renders the entire working world to a bounded PNG without writing files", async (t) => {
  const { root, worldDir } = await setup(t);
  const view = await viewWorld(root, { world });
  assert.deepEqual(bounds(view), { x: 0, y: 0, width, height });
  const png = decodePng(view.png);
  assert.equal(png.width, 1600);
  assert.equal(png.height, Math.round(height * 1600 / width));
  assert.deepEqual(readdirSync(worldDir).sort(), ["project.world.json", "working"]);
});

test("centers the default local region and shifts custom crops inside the edges", async (t) => {
  const { root } = await setup(t);
  const view = await viewWorld(root, { world, x: 1000, y: 500 });
  assert.deepEqual(bounds(view), { x: 700, y: 320, width: 600, height: 360 });
  assert.equal(decodePng(view.png).width, 1200);

  const corner = await viewWorld(root, { world, x: 0, y: 0, width: 2, height: 1 });
  assert.deepEqual(bounds(corner), { x: 0, y: 0, width: 2, height: 1 });
  const png = decodePng(corner.png);
  assert.equal(png.width, 4);
  assert.equal(png.height, 2);
  assert.deepEqual([...png.rgba.subarray(0, 8)], [23, 178, 77, 255, 23, 178, 77, 255]);
});

test("rejects invalid coordinates, dimensions, non-project paths, and untracked saves", async (t) => {
  const { root, working } = await setup(t);
  for (const args of [{ x: 1 }, { width: 2 }, { x: 2, y: 2, width: 0 }, { x: 1.2, y: 2 }, { x: width, y: 0 }]) {
    await assert.rejects(viewWorld(root, { world, ...args }), /coordinate|dimensions|bounds/i);
  }
  await assert.rejects(viewWorld(root, { world: "." }), /manifest path/);
  writeFileSync(join(working, "world.wld"), fixtureWorld());
  await assert.rejects(viewWorld(root, { world }), /changed since the manifest/i);
});

test("returns visible PNG content through the registered Pi tool", async (t) => {
  const { root } = await setup(t);
  let tool;
  register({ registerTool(value) { tool = value; } });
  assert.equal(tool.name, "view_world");
  const result = await tool.execute("view", { world, x: 0, y: 0, width: 2, height: 1 }, undefined, undefined, { cwd: root });
  assert.deepEqual(result.details, { x: 0, y: 0, width: 2, height: 1 });
  assert.match(result.content[0].text, /^PASS/);
  assert.ok(result.content[0].text.includes(`[Open in World Editor](${world})`));
  assert.doesNotMatch(result.content[0].text, /World PNG/);
  const image = result.content[1];
  assert.equal(image.type, "image");
  assert.equal(image.mimeType, "image/png");
  const png = decodePng(Buffer.from(image.data, "base64"));
  assert.equal(png.width, 4);
  assert.equal(png.height, 2);
});

test("view_world saves exactly the displayed PNG and links the actual file on conflict", async (t) => {
  const { root } = await setup(t);
  let tool;
  register({ registerTool(value) { tool = value; } });
  assert.ok((tool.parameters.properties ?? tool.parameters).out);
  const view = (out, x = 0) => tool.execute("view", { world, x, y: 0, width: 2, height: 1, out }, undefined, undefined, { cwd: root });
  const out = "your_mods/test/.preview/map (1).png";
  const first = await view(out);
  const original = Buffer.from(first.content[1].data, "base64");
  assert.deepEqual(readFileSync(join(root, out)), original);
  assert.ok(first.content[0].text.includes("[World PNG](your_mods/test/.preview/map%20%281%29.png)"));
  assert.ok(first.content[0].text.includes(`[Open in World Editor](${world})`));
  const second = await view(out, 100);
  assert.match(second.details.output, /^your_mods\/test\/\.preview\/map \(1\)_[0-9a-f-]{36}\.png$/);
  assert.ok(second.content[0].text.includes("NOTE: OUTPUT_CONFLICT. Renamed to " + second.details.output));
  assert.ok(second.content[0].text.includes(second.details.output.slice(-40) + ")"));
  assert.deepEqual(readFileSync(join(root, out)), original);
  assert.deepEqual(readFileSync(join(root, second.details.output)), Buffer.from(second.content[1].data, "base64"));
  for (const bad of ["your_mods/other/map.png", "your_mods/test/../map.png", "your_mods/test/map.txt"]) {
    await assert.rejects(view(bad));
  }
});

test("a selected world can publish previews in the bound project without following linked worlds", async t => {
  const { root, worldDir } = await setup(t);
  const base = "your_mods/test/worlds/3c73a2c1-2b3e-4150-b26c-b91ef4931a96";
  cpSync(worldDir, join(root, base), { recursive: true });
  let tool;
  register({ registerTool(value) { tool = value; } });
  const args = { world: base + "/project.world.json", x: 0, y: 0, out: "your_mods/test/.preview/one.png" };
  const result = await tool.execute("view", args, undefined, undefined, { cwd: root });
  assert.equal(result.details.output, args.out);
  assert.ok(result.content[0].text.includes(`[Open in World Editor](${args.world})`));
  const linked = "your_mods/test/worlds/aba7f190-4225-4f49-a4a0-462e67a2fdef";
  symlinkSync(worldDir, join(root, linked), "junction");
  await assert.rejects(viewWorld(root, { world: linked + "/project.world.json" }), /LINK/);
});

test("registered world previews preserve errors and never publish a cancelled result", async t => {
  const { root } = await setup(t);
  let tool;
  register({ registerTool(value) { tool = value; } });
  const out = "your_mods/test/.preview/invalid.png";
  const view = (x, signal) => tool.execute("view", { world, x, y: 0, out }, signal, undefined, { cwd: root });
  await assert.rejects(view(width), /out of world bounds/);
  await assert.rejects(view(0, AbortSignal.abort()), { name: "AbortError" });
  assert.deepEqual(readdirSync(join(root, "your_mods/test")), ["world"]);
});

test("texture defaults to spawn, returns its PNG and reports fallback textures", async t => {
  const { root } = await setup(t);
  let tool;
  register({ registerTool(v) { tool = v; } });
  const execute = args => tool.execute("texture", { world, mode: "texture", ...args }, undefined, undefined, { cwd: root });
  const out = "your_mods/test/.preview/spawn.png";
  const first = await execute({ out });
  assert.deepEqual(bounds(first.details), { x: 73, y: 291, width: 100, height: 60 });
  assert.match(first.content[0].text, /approximate lighting/);
  assert.ok(first.content[0].text.includes(`[Open in World Editor](${world})`));
  const png = decodePng(readFileSync(join(root, out)));
  assert.deepEqual([png.width, png.height], [1600, 960]);
  const second = await execute({ x: 0, y: 0, width: 2, height: 3, fullBright: true, out });
  assert.match(second.content[0].text, /full brightness/);
  assert.match(second.content[0].text, /textures are unavailable/);
  assert.match(second.content[0].text, /OUTPUT_CONFLICT/);
  assert.deepEqual(readFileSync(join(root, second.details.output)), Buffer.from(second.content[1].data, "base64"));
  const large = await viewWorld(root, { world, mode: "texture", width: 200 });
  const scaled = decodePng(large.png);
  assert.deepEqual([scaled.width, scaled.height], [1600, 480]);
});

function textureXnb(color) {
  const name = Buffer.from("Microsoft.Xna.Framework.Content.Texture2DReader");
  const body = Buffer.concat([Buffer.from([1, name.length]), name, Buffer.alloc(5), Buffer.from([1]), Buffer.alloc(20)]);
  const px = Buffer.alloc(288 * 270 * 4);
  px.fill(Buffer.from([...color,255]));
  for (const [i, value] of [0,288,270,1,px.length].entries()) body.writeInt32LE(value, body.length - 20 + i * 4);
  const file = Buffer.concat([Buffer.from("XNBw\x05\x00"), Buffer.alloc(4), body, px]);
  file.writeUInt32LE(file.length,6);
  return file;
}

test("texture reads local XNB files, prefers tML overrides and keeps map output unchanged", async t => {
  const { root } = await setup(t);
  const gameDir = join(root, "Terraria"), tmlDir = join(root, "tModLoader");
  const args = { world, x: 0, y: 0, width: 1, height: 1 };
  const original = await viewWorld(root, args);
  writeFileSync(join(root, ".gamer-agent.local.json"), JSON.stringify({ gameDir, tmlDir, gameAssembly: join(gameDir, "Terraria.exe") }));
  for (const [dir, color] of [[gameDir,[21,42,63]], [tmlDir,[200,33,45]]]) {
    const images = join(dir, "Content", "Images");
    mkdirSync(images, { recursive: true });
    writeFileSync(join(images, "Tiles_2.xnb"), textureXnb(color));
    const preview = await viewWorld(root, { ...args, mode: "texture", fullBright: true });
    const png = decodePng(preview.png);
    assert.deepEqual([png.width, png.height], [16, 16]);
    assert.deepEqual([...png.rgba.subarray(0, 4)], [...color,255]);
    assert.deepEqual(await viewWorld(root, { ...args, mode: "map" }), original);
  }
});

test("mod sheets use stored frames and display items use the overlay at the same coordinates", async t => {
  const { renderTexture } = await import("../tools/world/texture/render.mjs");
  const { root } = await setup(t);
  const project = join(root, "your_mods/test");
  function sprite(folder, name, width, height, color) {
    const path = join(project, "src/Workshop", folder);
    mkdirSync(path, { recursive: true });
    const rgba = Buffer.alloc(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) rgba.set(color(x, y), (width * y + x) * 4);
    }
    writeFileSync(join(path, name + ".png"), encodePng({ width, height, rgba }));
  }
  const red = [245, 12, 7, 255], green = [24, 208, 84, 255], blue = [12, 20, 213, 255];
  sprite("Tiles", "Altar", 34, 16, x => x < 18 ? red : green);
  sprite("Walls", "Panel", 468, 180, () => blue);
  sprite("Items", "Sword", 8, 8, () => green);
  sprite("Items", "Pie", 8, 24, (_, y) => y < 16 ? green : red);
  const tiles = { width: 8, height: 4, index: (x,y) => x*4+y, getTile: () => ({}) };
  const wld = { header: {}, worldTiles: { tiles }, tileEntities: { entities: [
    { type: 4, position: { x: 2, y: 0 } },
    { type: 6, position: { x: 6, y: 1 } },
  ] } };
  const twld = {
    tiles: {
      tileMap: [{ value: 1, mod: "Workshop", name: "Altar", framed: 1 }],
      tileData: Uint8Array.from([1,0,0,18,0,0,0,...Array(62).fill(0)]),
      wallMap: [{ value: 1, mod: "Workshop", name: "Panel" }],
      wallData: Uint8Array.from([...Array(8).fill(0),1,0,0,...Array(54).fill(0)]),
    },
    tileEntities: [
      { mod:"Terraria", X:2, Y:0, data:{ item:{ mod:"Workshop",name:"Sword" } } },
      { mod:"Terraria", X:6, Y:1, data:{ item:{ mod:"Workshop",name:"Pie" } } },
    ],
  };
  const draw = bright => renderTexture(root,project,wld,twld,{ x:0,y:0,width:8,height:4 },1600,bright);
  const result = draw(true);
  assert.deepEqual(result.missing, []);
  const { rgba, width } = result.image;
  const pixel = (x,y) => [...rgba.subarray((x+y*width)*4,(x+y*width)*4+4)];
  assert.deepEqual(pixel(8,8),green);
  assert.deepEqual(pixel(24,8),blue);
  assert.deepEqual(pixel(56,24),green);
  assert.deepEqual(pixel(104,30),red);
  assert.notDeepEqual(draw(false).image.rgba, result.image.rgba);
  twld.tiles.tileMap[0].name="Missing";
  assert.deepEqual(draw(true).missing, ["Workshop/Missing"]);
});

test("one call saves native-resolution texture and sends only the downscaled preview", async t => {
  const { root } = await setup(t);
  let tool;
  register({ registerTool(value) { tool = value; } });
  const args = { world, x: 3292, y: 365, mode: "texture", width: 192, height: 88 };
  const out = "your_mods/test/.preview/castle.png";
  const view = options => tool.execute("hd", options, undefined, undefined, { cwd: root });
  const dimensions = png => [png.readUInt32BE(16), png.readUInt32BE(20)];
  const chat = result => dimensions(Buffer.from(result.content[1].data, "base64"));
  const result = await view({ ...args, out });
  assert.deepEqual(dimensions(readFileSync(join(root, out))), [3072, 1408]);
  assert.deepEqual(chat(result), [1024, 469]);
  assert.match(result.content[0].text, /Saved PNG: 3072 x 1408 pixels/);
  assert.match(result.content[0].text, /Chat preview: 1024 x 469 pixels/);
  assert.equal(result.content.filter(c => c.type === "image").length, 1);
  assert.equal(result.details.output, out);
  assert.deepEqual(chat(await view(args)), [1024, 469]);
  const map = await view({ world, out: "your_mods/test/.preview/map.png" });
  assert.deepEqual(dimensions(readFileSync(join(root, map.details.output))), [1600, 457]);
  assert.deepEqual(chat(map), [1024, 292]);
  assert.deepEqual(chat(await view({ world })), [1024, 292]);
  assert.equal(readdirSync(join(root, "your_mods/test/.preview")).length, 2);
});

test("oversized texture exports respect the pixel budget without changing the requested bounds", async t => {
  const { root } = await setup(t);
  let tool;
  register({ registerTool(value) { tool = value; } });
  const out = "your_mods/test/.preview/large.png";
  const r = await tool.execute("large", { world, mode:"texture", width:360, height:220, fullBright:true, out }, undefined, undefined, {cwd:root});
  const b = readFileSync(join(root, out));
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20);
  assert.ok(w * h <= 16777216 && w * h > 16750000);
  assert.ok(Math.abs(w / h - 360 / 220) < 0.001);
  assert.deepEqual([r.details.width, r.details.height], [360, 220]);
});

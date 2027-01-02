import { boundSession } from "./fixtures/bound-session.mjs";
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
import { tag, writeModLayer } from "../tools/world/twld.mjs";
import { renderTexture } from "../tools/world/texture/render.mjs";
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
  const result = await tool.execute("view", { world, x: 0, y: 0, width: 2, height: 1 }, undefined, undefined, boundSession(root, "your_mods/test"));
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
  const view = (out, x = 0) => tool.execute("view", { world, x, y: 0, width: 2, height: 1, out }, undefined, undefined, boundSession(root, "your_mods/test"));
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
  const result = await tool.execute("view", args, undefined, undefined, boundSession(root, "your_mods/test"));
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
  const view = (x, signal) => tool.execute("view", { world, x, y: 0, out }, signal, undefined, boundSession(root, "your_mods/test"));
  await assert.rejects(view(width), /out of world bounds/);
  await assert.rejects(view(0, AbortSignal.abort()), { name: "AbortError" });
  assert.deepEqual(readdirSync(join(root, "your_mods/test")), ["world"]);
});

test("texture defaults to spawn, returns its PNG and reports fallback textures", async t => {
  const { root } = await setup(t);
  let tool;
  register({ registerTool(v) { tool = v; } });
  const execute = args => tool.execute("texture", { world, mode: "texture", ...args }, undefined, undefined, boundSession(root, "your_mods/test"));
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

function textureXnb(width, height, color) {
  const name = Buffer.from("Microsoft.Xna.Framework.Content.Texture2DReader");
  const body = Buffer.concat([Buffer.from([1, name.length]), name, Buffer.alloc(5), Buffer.from([1]), Buffer.alloc(20)]);
  const px = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const [r, g, b, a = 255] = color(x, y);
      px.set([r, g, b, a], (y * width + x) * 4);
    }
  for (const [i, value] of [0, width, height, 1, px.length].entries()) body.writeInt32LE(value, body.length - 20 + i * 4);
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
    writeFileSync(join(images, "Tiles_2.xnb"), textureXnb(288, 270, () => color));
    const preview = await viewWorld(root, { ...args, mode: "texture", fullBright: true });
    const png = decodePng(preview.png);
    assert.deepEqual([png.width, png.height], [16, 16]);
    assert.deepEqual([...png.rgba.subarray(0, 4)], [...color,255]);
    assert.deepEqual(await viewWorld(root, { ...args, mode: "map" }), original);
  }
});

test("mod sheets use stored frames and display items use the overlay at the same coordinates", async t => {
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
  const view = options => tool.execute("hd", options, undefined, undefined, boundSession(root, "your_mods/test"));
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
  const r = await tool.execute("large", { world, mode:"texture", width:360, height:220, fullBright:true, out }, undefined, undefined, boundSession(root, "your_mods/test"));
  const b = readFileSync(join(root, out));
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20);
  assert.ok(w * h <= 16777216 && w * h > 16750000);
  assert.ok(Math.abs(w / h - 360 / 220) < 0.001);
  assert.deepEqual([r.details.width, r.details.height], [360, 220]);
});

function drawFixture(t, id, texture, cells) {
  const root = mkdtempSync(join(tmpdir(), "world-sprite-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, "Content", "Images");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(root, "Terraria.exe"), "");
  writeFileSync(join(root, ".gamer-agent.local.json"), JSON.stringify({ gameDir: root, gameAssembly: join(root, "Terraria.exe") }));
  writeFileSync(join(dir, "Tiles_" + id + ".xnb"), texture);
  const tiles = { width: 12, height: 5, index: (x, y) => x * 5 + y, getTile: (x, y) => cells[y]?.[x] ?? {} };
  const world = { header: { worldSurface: -1 }, worldTiles: { tiles }, tileEntities: { entities: [] } };
  const { image } = renderTexture(root, root, world, {}, { x: 0, y: 1, width: 10, height: 3 }, 1600, true);
  return (x, y) => [...image.rgba.subarray((y * image.width + x) * 4, (y * image.width + x) * 4 + 3)];
}

// Each pixel identifies its source frame, so these checks do not need the game files.
function terrainFixture(t) {
  const root = mkdtempSync(join(tmpdir(), "world-terrain-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const vanilla = join(root, "Content", "Images");
  mkdirSync(vanilla, { recursive: true });
  writeFileSync(join(root, ".gamer-agent.local.json"), JSON.stringify({ gameDir: root }));
  const tile = (x, y) => [Math.floor(x / 18), Math.floor(y / 18), 72, 255];
  const wall = (x, y) => [Math.floor(x / 36), Math.floor(y / 36), 39,
    x % 36 >= 8 && x % 36 < 24 && y % 36 >= 8 && y % 36 < 24 ? 255 : 0];
  function sprite(name, w, h, paint = tile) {
    if (/^(Tiles|Wall)_/.test(name)) {
      writeFileSync(join(vanilla, name + ".xnb"), textureXnb(w, h, paint));
      return;
    }
    const folder = join(root, "src", "Studio", paint === wall ? "Walls" : "Tiles");
    mkdirSync(folder, { recursive: true });
    const rgba = Buffer.alloc(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
      rgba.set(paint(x, y), 4 * (y * w + x));
    writeFileSync(join(folder, name + ".png"), encodePng({ width:w, height:h, rgba }));
  }
  function draw(cells, terrain, x = 63, y = 64, size = 1, scale = 16) {
    const tiles = { width:130, height:130, index:(x,y) => x*130+y, getTile:(x,y) => ({...cells[x+","+y]}) };
    const side = tag({});
    for (const layer of ["tile","wall"]) {
      const entries = new Map();
      for (const [pos, cell] of Object.entries(cells))
        if (cell[layer]) entries.set(pos, {name:"Studio/"+cell[layer], frameX:cell.frameX, frameY:cell.frameY});
      writeModLayer(side, layer, entries, tiles.width, tiles.height);
    }
    const wld = { header:{worldSurface:100}, worldTiles:{tiles}, tileEntities:{entities:[]} };
    const { image, missing } = renderTexture(root, root, wld, {tiles:side},
      {x,y,width:size,height:size}, size*scale, true, terrain);
    assert.deepEqual(missing, []);
    const pixel = (u, v) => {
      const i = (v * image.width + u) * 4;
      return [...image.rgba.subarray(i,i+4)];
    };
    const center = (dx=0,dy=0) => pixel(dx*scale + (scale>>1), dy*scale + (scale>>1));
    center.pixel = pixel;
    return center;
  }
  return { draw, sprite, wall };
}

test("mod workbenches and altars retain their bottom pixels without extending 16 px grids", t => {
  const { draw, sprite } = terrainFixture(t);
  const color = (x, y) => [x, y, 72, 255];
  const sky = [139, 194, 246, 255];
  for (const [tile, cols, heights, height] of [
    ["Bench", 2, [18], 18],
    ["Altar", 3, [16, 18], 34],
    ["Grid", 2, [16, 16], 32],
  ]) {
    const rows = heights.length;
    // Remove the last column's padding. Keep opaque padding at the foot of the 16 px grid.
    sprite(tile, cols * 18 - 2, rows * 18, color);
    const cells = {};
    for (let x = 0; x < cols; x++) for (let y = 0; y < rows; y++)
      cells[(63 + x) + "," + (63 + y)] = { tile, frameX: 18*x, frameY: 18*y };
    const data = {
      coordinateWidth: 16, coordinateHeights: heights, coordinatePadding: 2,
      coordinateFullHeight: height + 2*rows, drawYOffset: 0,
    };
    const terrain = { tiles: { ["Studio/" + tile]: data } };
    const { pixel } = draw(cells, terrain, 63, 63, 4);
    for (let x = 0; x < cols * 16; x++) for (let y = 0; y < height; y++) {
      const sx = x + 2 * Math.floor(x / 16);
      const sy = y >= 16 && rows === 2 ? y + 2 : y;
      assert.deepEqual(pixel(x, y), color(sx, sy), tile + " at " + x + "," + y);
    }
    assert.deepEqual(pixel(0, height), sky);
    assert.deepEqual(pixel(cols * 16, 0), sky);
    const cropped = draw(cells, terrain, 63, 63 + rows);
    assert.deepEqual(cropped.pixel(0, 1), pixel(0, 16 * rows + 1));
    assert.deepEqual(draw(cells, undefined, 63, 63 + rows).pixel(0, 1), sky);
  }
});

test("mod furniture uses saved style frames, variable row heights and drawing offsets", t => {
  const { draw, sprite } = terrainFixture(t);
  const color = (x, y) => [x, y, 72, 255];
  sprite("Lamp", 41, 98, color);
  const data = {
    coordinateWidth: 20, coordinateHeights: [10, 17, 19], coordinatePadding: 1,
    coordinateFullHeight: 50, drawYOffset: -3,
  };
  // A vertical style with an extra pixel of padding after its last row.
  const lamp = frameY => ({ tile: "Lamp", frameX: 21, frameY });
  const cells = { "63,63": lamp(50), "63,64": lamp(61), "63,65": lamp(79) };
  const terrain = { tiles: { "Studio/Lamp": data } };
  const { pixel } = draw(cells, terrain, 62, 62, 5);
  assert.deepEqual(pixel(14, 13), color(21, 50));
  assert.deepEqual(pixel(33, 22), color(40, 59));
  assert.deepEqual(pixel(33, 23), [139, 194, 246, 255]);
  assert.deepEqual(pixel(16, 29), color(23, 61));
  assert.deepEqual(pixel(33, 63), color(40, 97));
  assert.deepEqual(draw(cells, terrain, 64, 65).pixel(1, 15), color(40, 97));
});

test("terrain reads diagonal neighbors across chunk and crop edges and keeps mod identities", t => {
  const {draw,sprite} = terrainFixture(t);
  sprite("Tiles_385",324,90);
  sprite("A",324,90);
  sprite("B",324,90);
  const corner = block => ({ "63,64":block, "63,63":block, "64,64":block });
  const terrain = {tiles:{"Studio/A":{eightWay:true},"Studio/B":{eightWay:true}}};
  assert.deepEqual(draw(corner({blockId:385}))(),[13,2,72,255]);
  const cells = corner({tile:"A"});
  assert.deepEqual(draw(cells,terrain)(),[13,2,72,255]);
  assert.deepEqual(draw(cells,terrain,62,63,3)(1,1),[13,2,72,255]);
  cells["64,63"] = {tile:"A"};
  assert.deepEqual(draw(cells,terrain)(),[4,4,72,255]);
  cells["64,64"] = {tile:"B"};
  assert.deepEqual(draw(cells,terrain)(),[8,3,72,255]);
  assert.deepEqual(draw(corner({tile:"A"}))(),[4,4,72,255]); // older manifest
});

test("custom grass and its vanilla soil form both sides of the join", t => {
  const {draw,sprite} = terrainFixture(t);
  sprite("Tiles_0",288,270);
  sprite("Turf",288,396);
  const cells = {};
  for(let x=62;x<=64;x++){
    cells[x+",64"] = {tile:"Turf"};
    cells[x+",65"] = cells[x+",66"] = {blockId:0};
  }
  const picture = draw(cells,{tiles:{"Studio/Turf":{soil:0}}},62,64,3);
  assert.equal(picture(1,0)[1],0);
  assert.equal(picture(1,1)[1],1);
});

test("continuous material pages follow the world position and require a matching sheet", t => {
  const {draw,sprite} = terrainFixture(t);
  for(const h of [270,396]){
    sprite("Repeat",1152,h*4,(x,y)=>[x/288|0,y/h|0,89,255]);
    const cells = {};
    for(let x=62;x<66;x++)for(let y=62;y<66;y++)cells[x+","+y]={tile:"Repeat"};
    const def = {solid:true,paged:true,...(h===396?{soil:0}:{})};
    const terrain={tiles:{"Studio/Repeat":def}};
    const picture = draw(cells,terrain,62,62,4);
    for(let x=0;x<4;x++)for(let y=0;y<4;y++)
      assert.deepEqual(picture(x,y),[(62+x)%4,(62+y)%4,89,255]);
    assert.deepEqual(draw(cells,terrain,63,63)(),picture(1,1));
    def.paged=false;
    assert.deepEqual(draw(cells,terrain,63,63)(),[0,0,89,255]);
  }
  sprite("Repeat",288,270);
  assert.equal(draw({"63,63":{tile:"Repeat"}},{tiles:{"Studio/Repeat":{paged:true,solid:true}}},63,63)()[2],72);
});

test("at subpixel zoom the sampled cells still use all their neighbors", t => {
  const {draw, sprite} = terrainFixture(t);
  sprite("Tiles_385", 324, 90);
  // Only the first of the two columns gets a screen pixel. The other still connects.
  const corner = { "63,64":{blockId:385}, "63,63":{blockId:385}, "64,64":{blockId:385} };
  assert.deepEqual(draw(corner, undefined, 63, 64, 2, 0.5)(), [13, 2, 72, 255]);
});

test("wall framing uses actual coordinates, connecting different materials and modes", t => {
  const {draw,sprite,wall} = terrainFixture(t);
  sprite("Wall_5",468,180,wall);
  sprite("Panel",468,252,wall);
  const patch = {};
  for(let x=63;x<=65;x++)for(let y=63;y<=65;y++)patch[x+","+y]={wallId:5};
  assert.deepEqual(draw(patch,undefined,64,64)(),[8,1,39,255]);
  patch["64,64"] = {wall:"Panel"};
  const at = (largeFrames,zoom=16)=>draw(patch,{walls:{"Studio/Panel":{largeFrames}}},64,64,1,zoom)();
  assert.deepEqual(at(1),[7,5,39,255]);
  assert.deepEqual(at(2),[6,1,39,255]);
  assert.deepEqual(at(1,13),at(1));
});

test("the last partial chunk has no out-of-range neighbors", t => {
  const {draw,sprite} = terrainFixture(t);
  sprite("Tiles_1",288,270);
  const edge = {};
  for(let x=127;x<130;x++)for(let y=127;y<130;y++)edge[x+","+y]={blockId:1};
  assert.equal(draw(edge,undefined,128,128,2)(1,1)[2],72);
});

test("tracks draw the back route first, then the front, including decorations across crop edges", t => {
  const texture = textureXnb(144, 144, (x, y) =>
    [Math.floor(x / 18), Math.floor(y / 18), 123, x === 19 && y === 1 ? 0 : 255]);
  const track = (frameX, frameY = -1) => ({ blockId: 314, frameX, frameY });
  const pixel = drawFixture(t, 314, texture, {
    0: [track(4), track(5)],
    2: [track(1), track(1, 6), track(21), track(30), track(35), track(999),
      { ...track(1), invisibleBlock: true }, { ...track(1), actuated: true }],
    4: [track(2), track(24)],
  });
  assert.deepEqual(pixel(8, 24), [1, 0, 123]);
  assert.deepEqual(pixel(16 + 1, 17), [0, 1, 123]);
  assert.deepEqual(pixel(16 + 8, 24), [1, 0, 123]);
  assert.deepEqual(pixel(40, 24), [1, 4, 123]);
  assert.deepEqual(pixel(56, 24), [2, 3, 123]);
  assert.deepEqual(pixel(72, 24), [7, 3, 123]);
  for (const x of [88, 104, 120]) assert.deepEqual(pixel(x, 24), pixel(152, 24));
  assert.deepEqual(pixel(8, 8), [0, 6, 123]);
  assert.deepEqual(pixel(24, 8), [1, 6, 123]);
  assert.deepEqual(pixel(8, 40), [0, 7, 123]);
  assert.deepEqual(pixel(24, 40), [1, 7, 123]);
});

test("painted tracks retain different colors on the two branches of a junction", t => {
  const atlas = textureXnb(144, 144, (x, y) => [190, 60, 20, x === 19 && y === 1 ? 0 : 255]);
  const track = (frameX, blockColor, frameY = -1) => ({ blockId: 314, frameX, frameY, blockColor });
  const pixel = drawFixture(t, 314, atlas, {
    1: { 3: track(4, 9) },
    2: [track(1, 5), track(1, 5), track(1, 0, 6), track(1, 1)],
  });
  assert.deepEqual(pixel(40, 24), [190, 20, 20]);
  assert.deepEqual(pixel(33, 17), [20, 20, 190]);
});

test("dressers wrap at 1998 px and an unknown frame keeps the standard crop", t => {
  const texture = textureXnb(1996, 70, (x, y) => [x % 256, y, 14]);
  const pixel = drawFixture(t, 88, texture, {
    2: [0, 1998, 2016, 92].map(frameX => ({ blockId: 88, frameX })),
  });
  assert.deepEqual(pixel(8, 24), [8, 8, 14]);
  assert.deepEqual(pixel(24, 24), [8, 44, 14]);
  assert.deepEqual(pixel(40, 24), [26, 44, 14]);
  assert.deepEqual(pixel(56, 24), [100, 8, 14]);
});

test("each registered furniture layout draws visible pixels from the installed textures",
  { skip: process.env.TERRARIA_ASSET_LIVE !== "1" }, t => {
    const root = process.cwd();
    const objects = JSON.parse(readFileSync("docs/game-data/tile-objects.json", "utf8"));
    let total = 0;
    // Render each texture's styles in a grid with two empty tiles on each side.
    for (const [name, { id, styles }] of Object.entries(objects)) {
      const w = Math.max(...styles.map(s => s.width)) + 4;
      const h = Math.max(...styles.map(s => s.height)) + 4;
      const cols = Math.ceil(Math.sqrt(styles.length * h / w));
      const width = cols * w, height = Math.ceil(styles.length / cols) * h;
      const tiles = {
        width, height, index: (x, y) => x * height + y,
        getTile(x, y) {
          const style = styles[Math.floor(y / h) * cols + Math.floor(x / w)];
          const pair = style?.frames[y % h - 2]?.[x % w - 2];
          return pair ? { blockId: id, frameX: pair[0], frameY: pair[1] } : {};
        },
      };
      const world = { header: { worldSurface: -1 }, worldTiles: { tiles }, tileEntities: { entities: [] } };
      const { image, missing } = renderTexture(root, root, world, {}, { x: 0, y: 0, width, height }, 4096, true);
      assert.deepEqual(missing, []);
      const sky = image.rgba.readUInt32BE(0);
      for (const [i, style] of styles.entries()) {
        const left = i % cols * w * 16, top = Math.floor(i / cols) * h * 16;
        let visible = false;
        for (let y = top; !visible && y < top + h * 16; y++)
          for (let x = left; !visible && x < left + w * 16; x++)
            visible = image.rgba.readUInt32BE((y * image.width + x) * 4) !== sky;
        assert.ok(visible, name + " style " + style.style + " variant " + i);
        total++;
      }
    }
    t.diagnostic(total + " layouts across " + Object.keys(objects).length + " tile types");
  });

test("another project can be viewed but cannot receive a PNG", async t => {
  const { root } = await setup(t);
  mkdirSync(join(root, "your_mods/other"));
  let tool;
  register({ registerTool(value) { tool = value; } });
  const view = out => tool.execute("view", { world, out }, undefined, undefined,
    boundSession(root, "your_mods/other"));
  assert.equal((await view()).content[1].type, "image");
  await assert.rejects(view("your_mods/test/map.png"), /WRONG_MOD/);
  assert.ok(!readdirSync(join(root, "your_mods/test")).includes("map.png"));
});

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { cpSync, mkdtempSync, symlinkSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { gzipSync } from "node:zlib";
import register from "../.pi/extensions/view-world.ts";
import { decodePng } from "../.pi/lib/art-png.ts";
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

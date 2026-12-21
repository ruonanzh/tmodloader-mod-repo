import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { Worker } from "node:worker_threads";

const width = 4200;
const height = 1200;
const sectionTable = 26;
const name = "Synthetic world";
const seed = "test-seed";
const spawn = { x: 2062, y: 171 };

function makeWorld() {
  const formatHeader = Buffer.alloc(sectionTable + 10 * 4 + 2);
  formatHeader.writeInt32LE(194);
  formatHeader.write("relogic", 4);
  formatHeader[11] = 2;
  formatHeader.writeInt16LE(10, 24);

  const header = Buffer.alloc(341 + name.length + seed.length);
  header[0] = name.length;
  header.write(name, 1);
  header[name.length + 1] = seed.length;
  header.write(seed, name.length + 2);
  const idOffset = name.length + seed.length + 26;
  header.writeInt32LE(37, idOffset);
  header.writeInt32LE(height, idOffset + 20);
  header.writeInt32LE(width, idOffset + 24);
  header.writeInt32LE(spawn.x, idOffset + 106);
  header.writeInt32LE(spawn.y, idOffset + 110);
  header.writeDoubleLE(250, idOffset + 114);
  header.writeDoubleLE(460, idOffset + 122);

  const tiles = [Buffer.from([
    2, 0,            // Active dirt, block ID zero.
    2, 2,            // Grass.
    4, 30,           // A grass wall with no block.
    8, 255,          // Water.
    16, 255,         // Lava.
    24, 255,         // Honey.
    9, 1, 128, 255,  // Shimmer: third flag byte has bit 7 set.
    3, 1, 8, 0, 1,   // Red paint on dirt: third flag byte has bit 3 set.
  ])];
  for (let x = 0; x < width; x++) {
    const run = Buffer.alloc(3);
    run[0] = 0x80;
    run.writeInt16LE(height - (x === 0 ? 9 : 1), 1);
    tiles.push(run);
  }
  const footer = Buffer.alloc(name.length + 6);
  footer[0] = 1;
  footer[1] = name.length;
  footer.write(name, 2);
  footer.writeInt32LE(37, name.length + 2);

  const sections = [
    header,
    Buffer.concat(tiles),
    Buffer.alloc(4), // Chests.
    Buffer.alloc(2), // Signs.
    Buffer.alloc(2), // NPCs.
    Buffer.alloc(4), // Tile entities.
    Buffer.alloc(4), // Weighted pressure plates.
    Buffer.alloc(4), // Town manager.
    footer,
  ];
  let offset = formatHeader.length;
  for (const [index, section] of sections.entries()) {
    formatHeader.writeInt32LE(offset, sectionTable + index * 4);
    offset += section.length;
  }
  return Buffer.concat([formatHeader, ...sections]);
}

async function renderInWorker(input, signal) {
  const bundle = readFileSync(new URL("../editors/world_editor/worker-bundle.js", import.meta.url), "utf8");
  const sandbox = {};
  runInNewContext(bundle, sandbox);
  assert.equal(typeof sandbox.WORLD_WORKER_SOURCE, "string");

  const worker = new Worker(`
    const { parentPort } = require("node:worker_threads");
    globalThis.self = globalThis;
    globalThis.fetch = () => { throw new Error("Network unavailable"); };
    globalThis.postMessage = (result, transfer) => {
      parentPort.postMessage(result, transfer);
      if (result.pixels && result.pixels.byteLength !== 0)
        throw new Error("Pixel buffer must be transferred");
    };
    globalThis.close = () => parentPort.close();
    globalThis.addEventListener = (type, handler, options) => {
      if (type !== "message" || !options?.once)
        throw new Error("Expected a single request");
      let received = false;
      parentPort.on("message", data => {
        if (received) return;
        received = true;
        handler({ data });
      });
    };
    ${sandbox.WORLD_WORKER_SOURCE}
  `, { eval: true });

  const replies = [];
  worker.on("message", reply => replies.push(reply));
  const exited = new Promise((resolve, reject) => {
    worker.once("error", reject);
    worker.once("exit", resolve);
  });
  const terminateOnAbort = () => { void worker.terminate(); };
  signal.addEventListener("abort", terminateOnAbort, { once: true });
  try {
    const bytes = Uint8Array.from(input).buffer;
    worker.postMessage({ bytes }, [bytes]);
    assert.equal(bytes.byteLength, 0);
    assert.equal(await exited, 0);
  } finally {
    signal.removeEventListener("abort", terminateOnAbort);
    await worker.terminate();
  }
  assert.equal(replies.length, 1);
  return replies[0];
}

test("offline worker sends exact metadata and row-major RGBA tiles", { timeout: 10000 }, async ({ signal }) => {
  const { pixels, ...metadata } = await renderInWorker(makeWorld(), signal);
  assert.deepEqual(metadata, { width, height, spawn, name, seed });
  assert.equal(pixels.byteLength, width * height * 4);
  const rgba = new Uint8Array(pixels);
  const pixel = (x, y) => Array.from(rgba.subarray((y * width + x) * 4, (y * width + x) * 4 + 4));
  assert.deepEqual(pixel(0, 0), [124, 88, 62, 255]); // Dirt.
  assert.deepEqual(pixel(0, 1), [23, 178, 77, 255]); // Grass.
  assert.deepEqual(pixel(0, 2), [23, 72, 19, 255]); // Grass wall.
  assert.deepEqual(pixel(0, 3), [9, 61, 191, 255]); // Water.
  assert.deepEqual(pixel(0, 4), [253, 32, 3, 255]); // Lava.
  assert.deepEqual(pixel(0, 5), [254, 194, 20, 255]); // Honey.
  assert.deepEqual(pixel(0, 6), [155, 112, 233, 255]); // Shimmer.
  assert.notDeepEqual(pixel(0, 7), pixel(0, 0)); // Paint.
  assert.notDeepEqual(pixel(1, 0), pixel(1, 200)); // Sky gradient.
  assert.deepEqual(pixel(1, 0), pixel(width - 1, 0));
  assert.notDeepEqual(pixel(width - 1, 250), pixel(width - 1, 460)); // Ground and cavern.
  assert.notDeepEqual(pixel(width - 1, 460), pixel(width - 1, height - 1)); // Cavern and underworld.
  assert.equal(pixel(width - 1, height - 1)[3], 255);
});

test("offline worker reports corrupted bytes and an out-of-bounds spawn", { timeout: 10000 }, async ({ signal }) => {
  const truncated = await renderInWorker(makeWorld().subarray(0, 100), signal);
  assert.match(truncated.error, /world section pointer/i);
  assert.deepEqual(Object.keys(truncated), ["error"]);

  const badSpawn = makeWorld();
  const headerStart = badSpawn.readInt32LE(sectionTable);
  const spawnX = headerStart + 26 + name.length + seed.length + 106;
  badSpawn.writeInt32LE(width, spawnX);
  const rejected = await renderInWorker(badSpawn, signal);
  assert.match(rejected.error, /spawn.*bounds/i);
  assert.deepEqual(Object.keys(rejected), ["error"]);
});

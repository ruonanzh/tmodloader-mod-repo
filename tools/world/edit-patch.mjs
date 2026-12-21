import assert from "node:assert/strict";
import { closeSync, openSync, writeSync } from "node:fs";
import { lstat, readFile } from "node:fs/promises";

export async function readProtectionIndex(path, { width, height }) {
  const length = 12 + width * height;
  const stat = await lstat(path);
  assert.ok(stat.isFile() && stat.size === length, "Invalid protection index size");
  const bytes = await readFile(path);
  assert.ok(bytes.length === length && bytes.toString("ascii", 0, 4) === "TWI1"
    && bytes.readUInt32LE(4) === width && bytes.readUInt32LE(8) === height,
  "Invalid protection index header");
  return bytes.subarray(12);
}

function integer(value, max) {
  assert.ok(Number.isInteger(value) && value >= 0 && value <= max, "Invalid patch value");
  return value;
}

export function writeBinaryPatch(path, records, signal) {
  const file = openSync(path, "wx");
  const bytes = Buffer.allocUnsafe(64 * 1024);
  const header = Buffer.alloc(8);
  header.write("TWP1");
  let used = 0;
  let offset = header.length;
  let count = 0;
  let lastX = -1;
  let lastY = -1;
  function write(buffer, length, position) {
    let written = 0;
    while (written < length)
      written += writeSync(file, buffer, written, length - written, position + written);
  }
  function flush() {
    signal?.throwIfAborted();
    write(bytes, used, offset);
    offset += used;
    used = 0;
  }
  try {
    for (const { x, y, blockId, wallId, liquidType, liquidAmount } of records) {
      if (bytes.length - used < 15) flush();
      integer(x, 0x7fffffff);
      integer(y, 0x7fffffff);
      assert.ok(x > lastX || (x === lastX && y > lastY), "Patch records must be unique and sorted");
      lastX = x;
      lastY = y;
      const liquid = liquidType !== undefined || liquidAmount !== undefined;
      const mask = (blockId !== undefined ? 1 : 0) | (wallId !== undefined ? 2 : 0) | (liquid ? 4 : 0);
      assert.ok(mask, "Empty patch record");
      used = bytes.writeInt32LE(x, used);
      used = bytes.writeInt32LE(y, used);
      used = bytes.writeUInt8(mask, used);
      if (mask & 1) used = bytes.writeUInt16LE(blockId === null ? 65535 : integer(blockId, 65534), used);
      if (mask & 2) used = bytes.writeUInt16LE(wallId === null ? 0 : integer(wallId, 65535), used);
      if (liquid) {
        const clear = liquidType === null || liquidAmount === null || liquidAmount === 0;
        used = bytes.writeUInt8(clear ? 0 : integer(liquidAmount, 255), used);
        used = bytes.writeUInt8(clear ? 0 : integer(liquidType - 1, 3), used);
      }
      count++;
    }
    flush();
    header.writeUInt32LE(count, 4);
    write(header, header.length, 0);
  } finally {
    closeSync(file);
  }
}

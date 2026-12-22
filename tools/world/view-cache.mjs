import { createHash } from "node:crypto";
import { constants, mkdirSync, readdirSync, renameSync } from "node:fs";
import { mkdtemp, open, rm, writeFile } from "node:fs/promises";
import { worldPaths } from "./paths.ts";
import { basename, join } from "node:path";
import { promisify } from "node:util";
import { gzip, gunzip } from "node:zlib";
import { project, requirePlain } from "../../.pi/lib/mod-artifacts.ts";

const gzipBytes = promisify(gzip);
const gunzipBytes = promisify(gunzip);
export const maxWorldBytes = 64 * 1024 ** 2;
const maxCompressedBytes = maxWorldBytes + 64 * 1024;
const partCharacters = 3 * 1024 ** 2;
const partBytes = partCharacters * 3 / 4;
const maxParts = Math.ceil(maxCompressedBytes / partBytes);
const usage = "Usage: node tools/world/view-cache.mjs your_mods/<project>/worlds/<candidate-id>/project.world.json";

function directoryExists(path) {
  const stat = requirePlain(path);
  if (stat && !stat.isDirectory()) throw Error("DIRECTORY: Expected a directory at " + path);
  return Boolean(stat);
}

function requireDirectory(path) {
  if (!directoryExists(path)) throw Error("DIRECTORY: Expected a directory at " + path);
}

async function readBounded(path, limit) {
  if (!requirePlain(path)?.isFile()) throw Error("FILE: Expected a regular file at " + path);
  const flags = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0);
  const handle = await open(path, flags);
  try {
    const before = await handle.stat();
    if (!before.isFile()) throw Error("FILE: Expected a regular file at " + path);
    if (before.size < 1 || before.size > limit) {
      throw Error("FILE_SIZE: Expected 1 to " + limit + " bytes at " + path);
    }
    const bytes = Buffer.allocUnsafe(before.size);
    let offset = 0;
    while (offset < bytes.length) {
      const { bytesRead } = await handle.read(bytes, offset, bytes.length - offset, offset);
      if (!bytesRead) throw Error("FILE_CHANGED: File ended while reading " + path);
      offset += bytesRead;
    }
    const after = await handle.stat();
    if (after.size !== before.size || after.mtimeMs !== before.mtimeMs) {
      throw Error("FILE_CHANGED: File changed while reading " + path);
    }
    return bytes;
  } finally {
    await handle.close();
  }
}

export function moveViewCache(directory, next, previous, move) {
  if (!directoryExists(directory)) {
    if (next) move(next, directory);
    return;
  }
  const chunks = next ? readdirSync(next).filter(name => /^(0|[1-9]\d*)\.txt$/.test(name)) : [];
  const names = new Set(readdirSync(directory));
  const existing = ["meta.json", ...chunks].filter(name => {
    const path = join(directory, name);
    const stat = requirePlain(path);
    if (!stat) return false;
    // A case-insensitive filesystem can resolve a different entry at this path.
    if (!names.has(name) || !stat.isFile()) throw Error("FILE: Expected a regular file at " + path);
    return true;
  });
  // Withdraw the old metadata before changing its chunks. Publish new metadata last.
  if (existing.length) mkdirSync(previous);
  for (const name of existing) move(join(directory, name), join(previous, name));
  if (next) {
    for (const name of [...chunks, "meta.json"]) move(join(next, name), join(directory, name));
  }
}

async function readCacheFile(path, limit) {
  try {
    return await readBounded(path, limit);
  } catch (cause) {
    if (cause.code !== "ENOENT" && !/^(FILE|FILE_SIZE|FILE_CHANGED):/.test(cause.message)) throw cause;
  }
}

async function reuseCache(directory, bytes, sha256) {
  if (!directoryExists(directory)) return;
  const encodedMeta = await readCacheFile(join(directory, "meta.json"), 1024);
  if (!encodedMeta) return;
  let meta;
  try {
    meta = JSON.parse(encodedMeta);
  } catch {
    return;
  }
  if (meta?.version !== 1 || meta.sha256 !== sha256 || meta.bytes !== bytes.length ||
    !Number.isSafeInteger(meta.parts) || meta.parts < 1 || meta.parts > maxParts) {
    return;
  }
  const chunks = [];
  for (let i = 0; i < meta.parts; i++) {
    const encoded = await readCacheFile(join(directory, `${i}.txt`), partCharacters);
    if (!encoded) return;
    const text = encoded.toString("utf8");
    const chunk = Buffer.from(text, "base64");
    if (text !== chunk.toString("base64") || (i < meta.parts - 1 && text.length !== partCharacters)) return;
    chunks.push(chunk);
  }
  const compressed = Buffer.concat(chunks);
  if (compressed.length > maxCompressedBytes) return;
  try {
    if ((await gunzipBytes(compressed, { maxOutputLength: bytes.length })).equals(bytes)) return meta;
  } catch (cause) {
    if (!["Z_DATA_ERROR", "Z_BUF_ERROR", "ERR_BUFFER_TOO_LARGE"].includes(cause.code)) throw cause;
  }
}

/** Prepare a text-bridge cache of the working .wld without modifying either save. */
export async function createViewCache(worldDir) {
  requireDirectory(worldDir);
  const working = join(worldDir, "working");
  const save = join(working, "world.wld");
  const directory = join(worldDir, "view");
  for (let attempt = 0; attempt < 2; attempt++) {
    requireDirectory(working);
    const before = requirePlain(save);
    function current() {
      requireDirectory(working);
      const after = requirePlain(save);
      return before && after && before.dev === after.dev && before.ino === after.ino &&
        before.size === after.size && before.mtimeMs === after.mtimeMs && before.ctimeMs === after.ctimeMs;
    }

    const bytes = await readBounded(save, maxWorldBytes);
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const cached = await reuseCache(directory, bytes, sha256);
    if (!current()) continue;
    if (cached) return cached;

    const compressed = await gzipBytes(bytes);
    if (compressed.length > maxCompressedBytes) throw Error("VIEW_CACHE_SIZE: World cache exceeds its size limit.");
    const parts = Math.ceil(compressed.length / partBytes);
    const meta = { version: 1, sha256, bytes: bytes.length, parts };
    const stage = await mkdtemp(join(worldDir, ".view-"));
    const next = join(stage, "next");
    let cleanup = true;
    try {
      mkdirSync(next);
      for (let i = 0; i < parts; i++) {
        const data = compressed.subarray(i * partBytes, (i + 1) * partBytes).toString("base64");
        await writeFile(join(next, `${i}.txt`), data, { flag: "wx" });
      }
      await writeFile(join(next, "meta.json"), JSON.stringify(meta) + "\n", { flag: "wx" });
      if (!current()) continue;
      const moves = [];
      try {
        moveViewCache(directory, next, join(stage, "previous"), (from, to) => {
          renameSync(from, to);
          moves.push([from, to]);
        });
      } catch (cause) {
        cleanup = false;
        for (const [from, to] of moves.reverse()) renameSync(to, from);
        cleanup = true;
        if (!moves.length && ["EEXIST", "ENOTEMPTY", "EPERM"].includes(cause.code) &&
          await reuseCache(directory, bytes, sha256)) continue;
        throw cause;
      }
    } finally {
      if (cleanup) await rm(stage, { recursive: true, force: true });
    }
    if (current()) return meta;
  }
  throw Error("FILE_CHANGED: File changed while reading " + save);
}

if (import.meta.main) {
  try {
    const args = process.argv.slice(2);
    if (args.length === 1 && args[0] === "--help") {
      console.log(usage);
    } else {
      if (args.length !== 1) throw Error("ARGUMENT: Supply one project.\n" + usage);
      const worldDir = basename(args[0]) === "project.world.json"
        ? worldPaths(args[0], process.cwd()).world
        : join(project(process.cwd(), args[0]), "world");
      requireDirectory(worldDir);
      if (!requirePlain(join(worldDir, "project.world.json"))?.isFile()) {
        throw Error("WORLD_REQUIRED: Select a world before preparing its map.");
      }
      await createViewCache(worldDir);
      console.log("PASS: World view cache is ready.");
    }
  } catch (error) {
    console.error("FAIL: " + (error instanceof Error ? error.message : String(error)));
    process.exitCode = 1;
  }
}

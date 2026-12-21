import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { mkdtemp, open, rename, rm, writeFile } from "node:fs/promises";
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

function requireDirectory(path) {
  if (!requirePlain(path)?.isDirectory()) throw Error("DIRECTORY: Expected a directory at " + path);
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

function invalidCache(directory, cause) {
  return Error("VIEW_CACHE_INVALID: Move the existing " + directory + " directory aside before preparing the map again.", { cause });
}

async function reuseCache(directory, bytes, sha256) {
  requireDirectory(directory);
  let meta;
  try {
    meta = JSON.parse(await readBounded(join(directory, "meta.json"), 1024));
  } catch (cause) {
    if (cause.message.startsWith("LINK:")) throw cause;
    throw invalidCache(directory, cause);
  }
  if (meta?.version !== 1 || typeof meta.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(meta.sha256) ||
    !Number.isSafeInteger(meta.bytes) || meta.bytes < 1 || meta.bytes > maxWorldBytes ||
    !Number.isSafeInteger(meta.parts) || meta.parts < 1 || meta.parts > maxParts) {
    throw invalidCache(directory);
  }
  if (meta.sha256 !== sha256 || meta.bytes !== bytes.length) {
    throw Error("VIEW_CACHE_STALE: Move the existing " + directory + " directory aside before preparing the current map.");
  }
  try {
    const chunks = [];
    for (let i = 0; i < meta.parts; i++) {
      const text = (await readBounded(join(directory, `${i}.txt`), partCharacters)).toString("utf8");
      const chunk = Buffer.from(text, "base64");
      if (text !== chunk.toString("base64") || (i < meta.parts - 1 && text.length !== partCharacters)) {
        throw Error("Invalid base64 chunk " + i);
      }
      chunks.push(chunk);
    }
    const compressed = Buffer.concat(chunks);
    if (compressed.length > maxCompressedBytes ||
      !(await gunzipBytes(compressed, { maxOutputLength: bytes.length })).equals(bytes)) {
      throw Error("Cache data differs from the working save");
    }
  } catch (cause) {
    if (cause.message.startsWith("LINK:")) throw cause;
    throw invalidCache(directory, cause);
  }
  return meta;
}

/** Prepare a text-bridge cache of the working .wld without modifying either save. */
export async function createViewCache(worldDir) {
  requireDirectory(worldDir);
  requireDirectory(join(worldDir, "working"));
  const bytes = await readBounded(join(worldDir, "working/world.wld"), maxWorldBytes);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const directory = join(worldDir, "view");
  if (requirePlain(directory)) return reuseCache(directory, bytes, sha256);

  const compressed = await gzipBytes(bytes);
  if (compressed.length > maxCompressedBytes) throw Error("VIEW_CACHE_SIZE: World cache exceeds its size limit.");
  const parts = Math.ceil(compressed.length / partBytes);
  const meta = { version: 1, sha256, bytes: bytes.length, parts };
  const stage = await mkdtemp(join(worldDir, ".view-"));
  try {
    for (let i = 0; i < parts; i++) {
      const data = compressed.subarray(i * partBytes, (i + 1) * partBytes).toString("base64");
      await writeFile(join(stage, `${i}.txt`), data, { flag: "wx" });
    }
    await writeFile(join(stage, "meta.json"), JSON.stringify(meta) + "\n", { flag: "wx" });
    try {
      await rename(stage, directory);
    } catch (cause) {
      if (!requirePlain(directory)) throw cause;
      return await reuseCache(directory, bytes, sha256);
    }
    return meta;
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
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

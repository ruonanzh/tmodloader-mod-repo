import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  truncateSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { createViewCache } from "../tools/world/view-cache.mjs";

const cli = fileURLToPath(new URL("../tools/world/view-cache.mjs", import.meta.url));
const project = "your_mods/valley";

function fixture(t, vanilla = Buffer.from("world bytes")) {
  const cwd = mkdtempSync(join(tmpdir(), "world-view-cache-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const world = join(cwd, project, "world");
  mkdirSync(join(world, "working"), { recursive: true });
  writeFileSync(join(world, "working/world.wld"), vanilla);
  writeFileSync(join(world, "working/world.twld"), "sidecar bytes");
  writeFileSync(join(world, "project.world.json"), '{"version":1}\n');
  return { cwd, world, vanilla, cache: join(world, "view") };
}

test("the cache round-trips multiple bounded chunks and leaves the saves intact", async (t) => {
  const { world, cache, vanilla } = fixture(t, randomBytes(2_500_000));
  const metadata = await createViewCache(world);
  assert.deepEqual(metadata, {
    version: 1,
    twldSha256: createHash("sha256").update("sidecar bytes").digest("hex"),
    sha256: createHash("sha256").update(vanilla).digest("hex"),
    bytes: vanilla.length,
    parts: 2,
  });
  assert.deepEqual(JSON.parse(readFileSync(join(cache, "meta.json"), "utf8")), metadata);
  assert.deepEqual(readdirSync(cache).sort(), ["0.txt", "1.txt", "meta.json"]);
  const chunks = [0, 1].map((i) => {
    const chunk = readFileSync(join(cache, `${i}.txt`), "utf8");
    assert.equal(chunk.length % 4, 0);
    assert.ok(chunk.length <= 3 * 1024 ** 2);
    return Buffer.from(chunk, "base64");
  });
  assert.deepEqual(gunzipSync(Buffer.concat(chunks)), vanilla);
  assert.deepEqual(readFileSync(join(world, "working/world.wld")), vanilla);
  assert.equal(readFileSync(join(world, "working/world.twld"), "utf8"), "sidecar bytes");
  assert.equal(readFileSync(join(world, "project.world.json"), "utf8"), '{"version":1}\n');
});

test("concurrent creation converges and a valid cache is reused", async (t) => {
  const { world, cache } = fixture(t);
  const [first, second] = await Promise.all([createViewCache(world), createViewCache(world)]);
  assert.deepEqual(first, second);
  assert.deepEqual(readdirSync(world).sort(), ["project.world.json", "view", "working"]);
  const metadataPath = join(cache, "meta.json");
  const time = new Date("2001-01-01T00:00:00Z");
  utimesSync(metadataPath, time, time);
  assert.deepEqual(await createViewCache(world), first);
  assert.equal(statSync(metadataPath).mtimeMs, time.valueOf());
});

test("stale and corrupted caches rebuild without overwriting unrelated files", async (t) => {
  const { world, cache } = fixture(t, randomBytes(2_500_000));
  await createViewCache(world);
  const save = join(world, "working/world.wld");
  const part = join(cache, "0.txt");
  const metadataPath = join(cache, "meta.json");
  const updated = Buffer.from("updated save");
  mkdirSync(join(cache, "notes"));
  writeFileSync(join(cache, "notes", "notes.txt"), "keep these notes");
  writeFileSync(join(cache, "00.txt"), "keep this distinct filename");
  writeFileSync(join(cache, "23.txt"), "keep this unrelated numbered file");
  writeFileSync(save, updated);
  const results = await Promise.all([createViewCache(world), createViewCache(world)]);
  assert.deepEqual(results[0], results[1]);
  assert.deepEqual(gunzipSync(Buffer.from(readFileSync(part, "utf8"), "base64")), updated);
  assert.equal(results[0].parts, 1);
  writeFileSync(part, "AAAA");
  assert.deepEqual(await createViewCache(world), results[0]);
  assert.deepEqual(gunzipSync(Buffer.from(readFileSync(part, "utf8"), "base64")), updated);
  writeFileSync(metadataPath, "{");
  assert.deepEqual(await createViewCache(world), results[0]);
  rmSync(part);
  assert.deepEqual(await createViewCache(world), results[0]);
  assert.deepEqual(gunzipSync(Buffer.from(readFileSync(part, "utf8"), "base64")), updated);
  assert.equal(readFileSync(join(cache, "notes", "notes.txt"), "utf8"), "keep these notes");
  assert.equal(readFileSync(join(cache, "00.txt"), "utf8"), "keep this distinct filename");
  assert.equal(readFileSync(join(cache, "23.txt"), "utf8"), "keep this unrelated numbered file");
  assert.deepEqual(readFileSync(save), updated);
  assert.equal(readFileSync(join(world, "working/world.twld"), "utf8"), "sidecar bytes");
});

test("an unsafe cache path blocks replacement before any cache file is changed", async (t) => {
  const { cwd, world, cache } = fixture(t);
  await createViewCache(world);
  const metadata = readFileSync(join(cache, "meta.json"));
  const external = join(cwd, "external.txt");
  writeFileSync(external, "outside world");
  const part = join(cache, "0.txt");
  rmSync(part);
  symlinkSync(external, part, "file");
  writeFileSync(join(world, "working/world.wld"), "updated save");
  await assert.rejects(createViewCache(world), /LINK/);
  assert.deepEqual(readFileSync(join(cache, "meta.json")), metadata);
  assert.equal(readFileSync(external, "utf8"), "outside world");
  rmSync(part);
  mkdirSync(part);
  await assert.rejects(createViewCache(world), /FILE/);
  assert.deepEqual(readFileSync(join(cache, "meta.json")), metadata);
});

test("a linked cache or working directory cannot take the operation outside the world", async (t) => {
  const { cwd, world, cache } = fixture(t);
  const external = join(cwd, "external");
  mkdirSync(external);
  symlinkSync(external, cache, "junction");
  await assert.rejects(createViewCache(world), /LINK/);
  rmSync(cache, { recursive: true, force: true });
  rmSync(join(world, "working"), { recursive: true, force: true });
  writeFileSync(join(external, "world.wld"), "outside world");
  symlinkSync(external, join(world, "working"), "junction");
  await assert.rejects(createViewCache(world), /LINK/);
  assert.equal(existsSync(cache), false);
  assert.deepEqual(readdirSync(external), ["world.wld"]);
});

test("oversize input is rejected before publishing a cache", async (t) => {
  const { world, cache } = fixture(t);
  truncateSync(join(world, "working/world.wld"), 64 * 1024 ** 2 + 1);
  await assert.rejects(createViewCache(world), /FILE_SIZE/);
  assert.equal(existsSync(cache), false);
});

test("the CLI prepares an existing world in your_mods", (t) => {
  const { cwd, cache } = fixture(t);
  const run = (path) => spawnSync(process.execPath, [cli, path], { cwd, encoding: "utf8" });
  const denied = run(".");
  assert.equal(denied.status, 1);
  assert.match(denied.stderr, /PROJECT/);
  const prepared = run(project);
  assert.equal(prepared.status, 0, prepared.stderr);
  assert.match(prepared.stdout, /^PASS: /);
  assert.ok(existsSync(join(cache, "meta.json")));
});

test("cache CLI rebuilds only the requested candidate", t => {
  const { cwd, world, cache } = fixture(t);
  const dir = join(cwd, project, "worlds", "3c73a2c1-2b3e-4150-b26c-b91ef4931a96");
  mkdirSync(join(dir, "working"), { recursive: true });
  writeFileSync(join(dir, "working/world.wld"), "selected");
  writeFileSync(join(dir, "project.world.json"), readFileSync(join(world, "project.world.json")));
  const cmd = spawnSync(process.execPath, [cli, join(dir, "project.world.json")], { cwd, encoding: "utf8" });
  assert.equal(cmd.status, 0, cmd.stderr);
  assert.ok(existsSync(join(dir, "view/meta.json")));
  assert.equal(existsSync(cache), false);
});

test("the editor cache follows sidecar-only changes and discards stale mod data", async t => {
  const { readTwld, writeTwld, writeModLayer } = await import("../tools/world/twld.mjs");
  await import("../editors/world_editor/transfer.js");
  const { world, vanilla, cwd } = fixture(t);
  const read = async path => ({ data: readFileSync(join(cwd, path), "utf8") });
  const file = join(world, "working/world.twld");
  const { gzipSync } = await import("node:zlib");
  const empty = gzipSync(Buffer.from("0a00000a000574696c65730000", "hex"));
  const raw = readTwld(empty);
  writeModLayer(raw.tiles, "tile", new Map([["1,1", { name: "Castle/Altar" }]]), 2, 2);
  const first = writeTwld(raw);
  writeFileSync(file, first);
  const meta = await createViewCache(world);
  assert.equal(meta.twldSha256, createHash("sha256").update(first).digest("hex"));
  const load = () => globalThis.readWorldPreview(read, project + "/world");
  const preview = await load();
  assert.deepEqual(Buffer.from(preview.bytes), vanilla);
  assert.ok(preview.mods.byteLength);
  writeFileSync(join(world, "view", meta.parts + ".txt"), "bad part");
  await assert.rejects(load(), {code: "VIEW_CACHE_INVALID"});
  await createViewCache(world);
  assert.deepEqual((await load()).mods, preview.mods);
  writeFileSync(file, empty);
  const updated = await createViewCache(world);
  assert.equal(updated.sha256, meta.sha256);
  assert.notEqual(updated.twldSha256, meta.twldSha256);
  assert.equal((await load()).mods, undefined);
});

test("an oversized or malformed sidecar leaves a usable vanilla preview", async t => {
  const {world} = fixture(t);
  const file = join(world, "working/world.twld");
  truncateSync(file, 128 * 1024 ** 2 + 1);
  assert.equal((await createViewCache(world)).mods, undefined);
  writeFileSync(file, "not a compressed save");
  assert.equal((await createViewCache(world)).mods, undefined);
});

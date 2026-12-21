import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { constants, createReadStream, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { open, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { readPaths } from "../../.pi/lib/game-paths.ts";
import { project, requirePlain, sha, verified } from "../../.pi/lib/mod-artifacts.ts";
import { readTmod } from "../../.pi/lib/tml-build.ts";
import { makeEditRules } from "./edit-rules.mjs";
import { createViewCache, maxWorldBytes } from "./view-cache.mjs";
import { createDraft, protectedCells } from "./viewer/draft.mjs";

const pair = ["wld", "twld"];
const maxSaveBytes = 512 * 1024 ** 2;
const digest = bytes => createHash("sha256").update(bytes).digest("hex");

async function pairHashes(dir, signal) {
  const [wld, twld] = await Promise.all(pair.map(async ext => {
    const path = join(dir, "world." + ext);
    const stat = requirePlain(path);
    assert.ok(stat?.isFile() && stat.size > 0, "Incomplete working pair: ." + ext);
    const hash = createHash("sha256");
    const flags = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0);
    for await (const bytes of createReadStream(path, { flags, signal })) hash.update(bytes);
    return hash.digest("hex");
  }));
  return { wld, twld };
}

export function readEditProject(manifestPath) {
  const file = resolve(manifestPath);
  const root = dirname(dirname(file));
  const workspace = dirname(dirname(root));
  project(workspace, root);
  const world = join(root, "world");
  assert.equal(file, join(world, "project.world.json"), "Expected a world project manifest");
  assert.ok(requirePlain(world)?.isDirectory() && requirePlain(file)?.isFile(), "Missing world project");
  const content = readFileSync(file);
  const manifest = JSON.parse(content.toString("utf8"));
  const revision = digest(content);
  assert.equal(manifest.version, 1, "Unsupported world manifest");
  assert.deepEqual(manifest.working, { wld: "working/world.wld", twld: "working/world.twld" }, "Unexpected working paths");
  const working = join(world, "working");
  assert.ok(requirePlain(working)?.isDirectory(), "Missing working directory");
  for (const ext of pair) assert.ok(requirePlain(join(working, "world." + ext))?.isFile(), "Missing working ." + ext);
  return { manifest, working, world, root, workspace, file, revision };
}

async function dependency({ manifest, root }, artifact) {
  if (!manifest.target) {
    assert.ok(!artifact, "Unexpected package for a world without a target");
    return;
  }
  const { name, version: modVersion, artifactHash } = manifest.target;
  const path = artifact ? resolve(artifact) : (await verified(root)).artifact;
  assert.equal(sha(path), artifactHash, "Target package has changed");
  const identity = readTmod(path);
  assert.equal(identity.name, name, "Unexpected target");
  return { ...identity, modVersion, artifactHash, artifact: path };
}

function checkHashes(manifest, hashes) {
  assert.deepEqual(hashes, manifest.workingHashes ?? manifest.hashes, "World changed since the manifest was saved");
}

function checkIdentity(wld, manifest) {
  const { width, height } = wld.worldTiles.tiles;
  assert.ok(manifest.width === width && manifest.height === height &&
    String(manifest.seed) === wld.header.seedText, "World dimensions or seed do not match the manifest");
}

async function readSave(path, signal) {
  assert.ok(requirePlain(path)?.isFile(), "Expected a regular world save");
  const file = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const info = await file.stat();
    assert.ok(info.isFile() && info.size > 0 && info.size <= maxSaveBytes, "Expected a nonempty world save up to 512 MiB");
    const bytes = Buffer.allocUnsafe(info.size);
    let offset = 0;
    while (offset < bytes.length) {
      signal?.throwIfAborted();
      const { bytesRead } = await file.read(bytes, offset, bytes.length - offset, offset);
      assert.ok(bytesRead > 0, "World changed while reading");
      offset += bytesRead;
    }
    assert.equal((await file.stat()).size, info.size, "World changed while reading");
    return bytes;
  } finally {
    await file.close();
  }
}

export async function readWorkingWorld({ manifest, working, file, revision }, signal) {
  const [wldBytes, twldBytes] = await Promise.all(pair.map(ext => readSave(join(working, "world." + ext), signal)));
  checkHashes(manifest, { wld: digest(wldBytes), twld: digest(twldBytes) });
  const { readWld, readTwld } = await import("./codec.mjs");
  const wld = await readWld(wldBytes);
  const twld = await readTwld(twldBytes);
  checkIdentity(wld, manifest);
  assert.equal(sha(file), revision, "World manifest revision changed while opening");
  return { wld, twld };
}

async function stageWorld(raw, next, manifest, signal) {
  checkIdentity(raw.wld, manifest);
  const { writeWld, readTwld, writeTwld } = await import("./codec.mjs");
  signal?.throwIfAborted();
  const wld = await writeWld(raw.wld);
  const twld = await writeTwld(raw.twld);
  assert.deepEqual(await readTwld(twld), raw.twld, "Some .twld changes could not be saved");
  mkdirSync(next);
  await writeFile(join(next, "world.wld"), wld, { flag: "wx", signal });
  await writeFile(join(next, "world.twld"), twld, { flag: "wx", signal });
  return { wld: digest(wld), twld: digest(twld) };
}

function loadEditRules() {
  const [tiles, walls] = ["tiles", "walls"].map(name =>
    readFileSync(new URL("../../docs/game-data/" + name + ".tsv", import.meta.url), "utf8")
      .trimEnd().split(/\r?\n/).slice(1).map(line => line.split("\t")),
  );
  const ordinary = tiles.filter(([, , , , solid, framed]) => solid === "true" && framed === "false")
    .map(([id]) => Number(id));
  return makeEditRules(ordinary, new Set(walls.map(([id]) => Number(id))));
}

function protectOverlay(tiles, sidecar, protectedAt) {
  const modTiles = new Set();
  if (!sidecar) return modTiles;
  assert.ok(!Object.hasOwn(sidecar, "data"), "The map editor cannot apply edits to legacy mod tile data");
  // tModLoader TileIO serializes these streams in column-major tile order.
  for (const [data, entries, foreground] of [
    [sidecar.tileData, sidecar.tileMap, true],
    [sidecar.wallData, sidecar.wallMap, false],
  ]) {
    if (data === undefined && !entries?.length) continue;
    assert.ok(data instanceof Uint8Array && Array.isArray(entries), "Invalid mod tile or wall data");
    const sizes = new Map(entries.map(entry => [entry.value & 0xffff, foreground && entry.framed ? 5 : 1]));
    if (sizes.size === 0 && data.byteLength === 2 * tiles.count) {
      assert.ok(!data.some(Boolean), "Missing mod tile or wall records");
      continue;
    }
    const bytes = new DataView(data.buffer, data.byteOffset, data.byteLength);
    let offset = 0;
    for (let index = 0; index < tiles.count; index++) {
      const id = bytes.getUint16(offset, true);
      offset += 2;
      if (id === 0) continue;
      const size = sizes.get(id);
      assert.ok(size, "Unknown mod tile or wall record");
      offset += size;
      protectedAt.add(index);
      if (foreground) modTiles.add(index);
    }
    assert.equal(offset, bytes.byteLength, "Invalid mod tile or wall data length");
  }
  return modTiles;
}

function applyRectangles({ wld, twld }, operations) {
  assert.ok(Array.isArray(operations) && operations.length > 0 && operations.length <= 256, "Expected 1 to 256 edit rectangles");
  const tiles = wld.worldTiles.tiles;
  const protectedAt = protectedCells(tiles, {
    chests: [
      ...wld.chests.chests,
      ...(twld.chests ?? []).map(({ x, y }) => ({ position: { x, y } })),
    ],
    signs: wld.signs.signs,
    entities: [
      ...wld.tileEntities.entities,
      ...(twld.tileEntities ?? []).map(({ X: x, Y: y }) => ({ position: { x, y } })),
    ],
  });
  const modTiles = protectOverlay(tiles, twld.tiles, protectedAt);
  const draft = createDraft(tiles, loadEditRules(), protectedAt, { deferLiquidCheck: true, modTiles });
  let area = 0;
  for (const operation of operations) {
    area += operation?.width * operation?.height;
    assert.ok(area <= 1_000_000, "Edit area exceeds 1000000 cells");
    draft("paint", operation);
  }
  return draft("stats").counts;
}

export async function saveWorldEdits(input, run) {
  const context = readEditProject(input.manifestPath);
  const { manifest, working, world, workspace, file, revision } = context;
  const stage = join(world, ".world-edit");
  // Lock serialization, native verification and publication to one save.
  mkdirSync(stage);
  let cleanup = true;
  try {
    assert.equal(sha(file), revision, "Manifest changed before save");
    const before = await pairHashes(working, input.signal);
    if (input.changeId !== undefined && manifest.lastEditorChangeId === input.changeId) {
      assert.deepEqual(before, manifest.workingHashes, "World changed after save");
      input.onAccepted?.();
      return;
    }
    assert.equal(input.baseRevision, input.raw ? revision : revision.slice(0, 32), "World manifest revision changed");
    checkHashes(manifest, before);
    input.onAccepted?.();

    const tmlDir = input.tmlDir ?? readPaths(workspace).tmlDir;
    assert.ok(tmlDir, "Missing tModLoader installation");
    const target = await dependency(context, input.artifact);
    const native = join(stage, "native");
    mkdirSync(native);
    const raw = input.raw ?? await readWorkingWorld(context, input.signal);
    const edit = input.raw ? undefined : applyRectangles(raw, input.operations);
    const next = join(stage, "working");
    const hashes = await stageWorld(raw, next, manifest, input.signal);
    const execute = run ?? (await import("./edit-native.ts")).validateWorldPair;
    const { verification, timings } = await execute({
      stage: native, working: next, target, tmlDir, tmlVersion: manifest.tmlVersion, signal: input.signal,
    });
    assert.ok(verification.width === manifest.width && verification.height === manifest.height,
      "Native verification dimensions do not match the manifest");
    assert.deepEqual(await pairHashes(next, input.signal), hashes, "Staged world changed during native verification");
    const preview = requirePlain(join(next, "world.wld")).size <= maxWorldBytes;
    if (preview) await createViewCache(stage);
    const metadata = { ...manifest, workingHashes: hashes };
    if (input.changeId === undefined) delete metadata.lastEditorChangeId;
    else metadata.lastEditorChangeId = input.changeId;
    writeFileSync(join(stage, basename(file)), JSON.stringify(metadata, null, 2) + "\n");
    assert.deepEqual(await pairHashes(working, input.signal), before, "World changed during save");
    assert.equal(sha(file), revision, "Manifest changed during save");
    input.signal?.throwIfAborted();
    assert.deepEqual(readdirSync(working).sort(), ["world.twld", "world.wld"], "Unexpected files in working directory");
    const existing = requirePlain(join(world, "view"));
    if (existing) assert.ok(existing.isDirectory() && readdirSync(join(world, "view")).every(
      name => /^(meta\.json|\d+\.txt)$/.test(name)), "Unexpected map cache files");

    // Publish both save files with a directory rename. The manifest is the final
    // notification for readers. Reverse completed moves if publication fails.
    const moves = [];
    function move(from, to) {
      renameSync(from, to);
      moves.push([from, to]);
    }
    try {
      move(working, join(stage, "previous"));
      move(next, working);
      if (existing) move(join(world, "view"), join(stage, "previous-view"));
      if (preview) move(join(stage, "view"), join(world, "view"));
      move(join(stage, basename(file)), file);
    } catch (cause) {
      cleanup = false;
      for (const [from, to] of moves.reverse()) renameSync(to, from);
      cleanup = true;
      throw cause;
    }
    return { ...(edit && { edit }), verification, timings, hashes };
  } finally {
    if (cleanup) rmSync(stage, { recursive: true, force: true, maxRetries: 3 });
  }
}

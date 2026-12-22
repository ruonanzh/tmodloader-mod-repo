import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { constants, createReadStream, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { open, writeFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { readPaths } from "../../.pi/lib/game-paths.ts";
import { worldPaths } from "./paths.ts";
import { requirePlain, sha, verified } from "../../.pi/lib/mod-artifacts.ts";
import { readTmod } from "../../.pi/lib/tml-build.ts";
import { makeEditRules } from "./edit-rules.mjs";
import { createViewCache, maxWorldBytes, moveViewCache } from "./view-cache.mjs";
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
  const { file, world, root, workspace } = worldPaths(manifestPath);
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

async function dependency({ manifest, root }, { artifact, mod }) {
  if (!manifest.target && mod !== true) {
    assert.ok(!artifact, "Unexpected package for a world without a target");
    return;
  }
  const current = artifact ? { artifact: resolve(artifact) } : await verified(root);
  const artifactHash = current.artifactHash ?? sha(current.artifact);
  const identity = readTmod(current.artifact);
  if (manifest.target) assert.equal(identity.name, manifest.target.name, "Unexpected target");
  return { ...identity, artifactHash, artifact: current.artifact };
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

async function stageWorld(raw, next, manifest, target, signal) {
  checkIdentity(raw.wld, manifest);
  const { writeWld, readTwld, writeTwld } = await import("./codec.mjs");
  signal?.throwIfAborted();
  const wld = await writeWld(raw.wld);
  let twld = writeTwld(raw.twld);
  const sidecar = readTwld(twld);
  assert.deepEqual(sidecar, raw.twld, "Some .twld changes could not be saved");
  const usedMods = sidecar["0header"]?.usedMods;
  let boundMods;
  if (target && Array.isArray(usedMods) && usedMods.length === 0) {
    // The decoded list retains its element type.
    boundMods = raw.twld["0header"].usedMods;
    usedMods.push(target.name);
    twld = writeTwld(sidecar);
    assert.deepEqual(readTwld(twld), sidecar, "World mod list could not be saved");
  }
  mkdirSync(next);
  await writeFile(join(next, "world.wld"), wld, { flag: "wx", signal });
  await writeFile(join(next, "world.twld"), twld, { flag: "wx", signal });
  return { hashes: { wld: digest(wld), twld: digest(twld) }, boundMods };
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
    const target = await dependency(context, input);
    const native = join(stage, "native");
    mkdirSync(native);
    const raw = input.raw ?? await readWorkingWorld(context, input.signal);
    const edit = input.raw ? undefined : applyRectangles(raw, input.operations);
    const next = join(stage, "working");
    const { hashes, boundMods } = await stageWorld(raw, next, manifest, target, input.signal);
    const execute = run ?? (await import("./edit-native.ts")).validateWorldPair;
    const { verification, timings } = await execute({
      stage: native, working: next, target, tmlDir, signal: input.signal,
    });
    assert.ok(verification.width === manifest.width && verification.height === manifest.height,
      "Native verification dimensions do not match the manifest");
    assert.deepEqual(await pairHashes(next, input.signal), hashes, "Staged world changed during native verification");
    const preview = requirePlain(join(next, "world.wld")).size <= maxWorldBytes;
    if (preview) await createViewCache(stage);
    const metadata = { ...manifest, workingHashes: hashes };
    if (verification.tmlVersion) metadata.tmlVersion = verification.tmlVersion;
    if (target) metadata.target = {
      name: target.name, version: verification.targetVersion, artifactHash: target.artifactHash,
    };
    if (input.changeId === undefined) delete metadata.lastEditorChangeId;
    else metadata.lastEditorChangeId = input.changeId;
    const content = JSON.stringify(metadata, null, 2) + "\n";
    const publishedRevision = digest(content);
    writeFileSync(join(stage, basename(file)), content);
    assert.deepEqual(await pairHashes(working, input.signal), before, "World changed during save");
    assert.equal(sha(file), revision, "Manifest changed during save");
    input.signal?.throwIfAborted();
    // Replace the managed files in place. Publish the manifest last and
    // reverse completed moves if publication fails.
    const previous = join(stage, "previous");
    mkdirSync(previous);
    const moves = [];
    function move(from, to) {
      renameSync(from, to);
      moves.push([from, to]);
    }
    if (boundMods) {
      assert.ok(boundMods === raw.twld["0header"]?.usedMods && boundMods.length === 0,
        "World mod list changed during save");
      boundMods.push(target.name);
    }
    try {
      for (const ext of pair) {
        const name = "world." + ext;
        move(join(working, name), join(previous, name));
        move(join(next, name), join(working, name));
      }
      moveViewCache(join(world, "view"), preview ? join(stage, "view") : undefined, join(stage, "previous-view"), move);
      move(join(stage, basename(file)), file);
    } catch (cause) {
      cleanup = false;
      boundMods?.pop();
      for (const [from, to] of moves.reverse()) renameSync(to, from);
      cleanup = true;
      throw cause;
    }
    return { ...(edit && { edit }), verification, timings, hashes, revision: publishedRevision };
  } finally {
    if (cleanup) rmSync(stage, { recursive: true, force: true, maxRetries: 3 });
  }
}

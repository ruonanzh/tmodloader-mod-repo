import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { constants, createReadStream, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { open, writeFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { readPaths } from "../../.pi/lib/game-paths.ts";
import { worldPaths } from "./paths.ts";
import { requirePlain, sha, verified } from "../../.pi/lib/mod-artifacts.ts";
import { readTmod } from "../../.pi/lib/tml-build.ts";
import { createViewCache, maxWorldBytes, moveViewCache } from "./view-cache.mjs";
import { createDraft } from "./viewer/draft.mjs";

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

async function readWorkingPair({ manifest, working }, signal) {
  const [wldBytes, twldBytes] = await Promise.all(pair.map(ext => readSave(join(working, "world." + ext), signal)));
  checkHashes(manifest, { wld: digest(wldBytes), twld: digest(twldBytes) });
  return { wldBytes, twldBytes };
}

export async function readWorkingWorld(context, signal) {
  const { manifest, file, revision } = context;
  const { wldBytes, twldBytes } = await readWorkingPair(context, signal);
  const { readWld, readTwld } = await import("./codec.mjs");
  const wld = await readWld(wldBytes);
  const twld = await readTwld(twldBytes);
  checkIdentity(wld, manifest);
  assert.equal(sha(file), revision, "World manifest revision changed while opening");
  return { wld, twld };
}

async function encodeSidecar(raw, target) {
  const { readTwld, writeTwld } = await import("./codec.mjs");
  let twld = writeTwld(raw);
  const sidecar = readTwld(twld);
  assert.deepEqual(sidecar, raw, "Some .twld changes could not be saved");
  const usedMods = sidecar["0header"]?.usedMods;
  let boundMods;
  if (target && Array.isArray(usedMods) && !usedMods.includes(target.name)) {
    // The decoded list retains its element type.
    boundMods = raw["0header"].usedMods;
    usedMods.push(target.name);
    twld = writeTwld(sidecar);
    assert.deepEqual(readTwld(twld), sidecar, "World mod list could not be saved");
  }
  return { twld, boundMods };
}

async function stageWorld(world, twld, next, signal) {
  const { writeWld } = await import("./codec.mjs");
  signal?.throwIfAborted();
  const wld = await writeWld(world);
  mkdirSync(next);
  await writeFile(join(next, "world.wld"), wld, { flag: "wx", signal });
  await writeFile(join(next, "world.twld"), twld, { flag: "wx", signal });
  return { wld: digest(wld), twld: digest(twld) };
}

function loadEditRules() {
  const [tiles, walls] = ["tiles", "walls"].map(name => {
    const tsv = readFileSync(new URL("../../docs/game-data/" + name + ".tsv", import.meta.url), "utf8");
    return new Set(tsv.trimEnd().split(/\r?\n/).slice(1).map(line => Number(line.split("\t", 1)[0])));
  });
  return { tiles, walls };
}

function applyRectangles(tiles, operations, signal) {
  assert.ok(Array.isArray(operations) && operations.length > 0, "Expected edit rectangles");
  const draft = createDraft(tiles, loadEditRules());
  draft("begin");
  for (const operation of operations) {
    signal?.throwIfAborted();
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
    let wld;
    let twld;
    let boundMods;
    let edit;
    if (input.raw) {
      wld = input.raw.wld;
      checkIdentity(wld, manifest);
      ({ twld, boundMods } = await encodeSidecar(input.raw.twld, target));
    } else {
      const { wldBytes, twldBytes } = await readWorkingPair(context, input.signal);
      const { readWld } = await import("./codec.mjs");
      wld = await readWld(wldBytes);
      twld = twldBytes;
      checkIdentity(wld, manifest);
      assert.equal(sha(file), revision, "World manifest revision changed while opening");
      edit = applyRectangles(wld.worldTiles.tiles, input.operations, input.signal);
    }
    const next = join(stage, "working");
    const hashes = await stageWorld(wld, twld, next, input.signal);
    const execute = run ?? (await import("./edit-native.ts")).validateWorldPair;
    const { verification: { terrain, ...verification }, timings } = await execute({
      stage: native, working: next, target, tmlDir, signal: input.signal,
    });
    assert.ok(verification.width === manifest.width && verification.height === manifest.height,
      "Native verification dimensions do not match the manifest");
    assert.deepEqual(await pairHashes(next, input.signal), hashes, "Staged world changed during native verification");
    const preview = requirePlain(join(next, "world.wld")).size <= maxWorldBytes;
    if (preview) await createViewCache(stage);
    const metadata = { ...manifest, workingHashes: hashes, terrain: target && terrain };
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
      assert.ok(boundMods === input.raw.twld["0header"]?.usedMods && !boundMods.includes(target.name),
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

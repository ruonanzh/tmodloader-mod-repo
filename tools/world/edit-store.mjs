import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { readPaths } from "../../.pi/lib/game-paths.ts";
import { project, requirePlain, sha, verified } from "../../.pi/lib/mod-artifacts.ts";
import { readTmod } from "../../.pi/lib/tml-build.ts";
import { createViewCache, maxWorldBytes } from "./view-cache.mjs";

const pair = ["wld", "twld"];
function pairHashes(dir) {
  return { wld: sha(join(dir, "world.wld")), twld: sha(join(dir, "world.twld")) };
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
  const revision = createHash("sha256").update(content).digest("hex");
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

export async function saveWorldEdits(input, run) {
  const context = readEditProject(input.manifestPath);
  const { manifest, working, world, workspace, file, revision } = context;
  const stage = join(world, ".world-edit");
  // Exclusive for the entire native load/save. Never reuse a previous interrupted save.
  mkdirSync(stage);
  let cleanup = true;
  try {
    assert.equal(sha(file), revision, "Manifest changed before save");
    const before = pairHashes(working);
    if (input.changeId !== undefined) {
      if (manifest.lastEditorChangeId === input.changeId) {
        assert.deepEqual(before, manifest.workingHashes, "World changed after save");
        input.onAccepted?.();
        return;
      }
      assert.equal(input.baseRevision, revision.slice(0, 32), "World manifest revision changed");
      assert.deepEqual(before, manifest.workingHashes ?? manifest.hashes, "World changed since the manifest was saved");
      input.onAccepted?.();
    }
    const tmlDir = input.tmlDir ?? readPaths(workspace).tmlDir;
    assert.ok(tmlDir, "Missing tModLoader installation");
    const target = await dependency(context, input.artifact);
    const native = join(stage, "native");
    mkdirSync(native);
    const execute = run ?? (await import("./edit-native.ts")).runNativeEdit;
    const { directory, edit, verification, timings } = await execute({
      stage: native, working, target, tmlDir, operations: input.operations,
      tmlVersion: manifest.tmlVersion, signal: input.signal,
    });
    const next = join(stage, "working");
    mkdirSync(next);
    for (const ext of pair) {
      const source = join(directory, "world." + ext);
      const stat = requirePlain(source);
      assert.ok(stat?.isFile() && stat.size > 0, "Incomplete saved pair");
      copyFileSync(source, join(next, basename(source)));
    }
    const hashes = pairHashes(next);
    const preview = requirePlain(join(next, "world.wld")).size <= maxWorldBytes;
    if (preview) await createViewCache(stage);
    const metadata = { ...manifest, workingHashes: hashes };
    if (input.changeId === undefined) delete metadata.lastEditorChangeId;
    else metadata.lastEditorChangeId = input.changeId;
    writeFileSync(join(stage, basename(file)), JSON.stringify(metadata, null, 2) + "\n");
    assert.equal(sha(file), revision, "Manifest changed during save");
    assert.deepEqual(pairHashes(working), before, "World changed during save");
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
    return { edit, verification, timings, hashes };
  } finally {
    if (cleanup) rmSync(stage, { recursive: true, force: true, maxRetries: 3 });
  }
}

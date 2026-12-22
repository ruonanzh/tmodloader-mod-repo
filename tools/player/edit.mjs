import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import {
  copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmdirSync, rmSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { readPaths } from "../../.pi/lib/game-paths.ts";
import { project, requirePlain, sha, verified } from "../../.pi/lib/mod-artifacts.ts";
import { generate } from "./native.mjs";

const manifestName = "project.player.json";
const working = { plr: "working/player.plr", tplr: "working/player.tplr" };
const drafts = new WeakMap();
function context(projectDir, id) {
  assert.ok(typeof id === "string" && /^[a-z0-9][a-z0-9_-]{0,63}$/.test(id)
    && !/^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/.test(id), "Invalid player ID");
  const root = resolve(projectDir);
  const modRoot = project(dirname(dirname(root)), root);
  const workspace = dirname(dirname(modRoot));
  const parent = join(modRoot, "players");
  const dir = join(parent, id);
  for (const path of [parent, dir]) {
    const stat = requirePlain(path);
    assert.ok(!stat || stat.isDirectory(), "Expected a player directory");
  }
  return { id, root: modRoot, workspace, parent, dir, manifestPath: join(dir, manifestName) };
}

function snapshot(player) {
  assert.ok(player && typeof player.name === "string" && player.name.trim(), "Expected a player name");
  return JSON.parse(JSON.stringify(player));
}

function hashes(dir) {
  assert.ok(requirePlain(join(dir, "working"))?.isDirectory(), "Missing working directory");
  return Object.fromEntries(Object.entries(working).map(([ext, path]) => {
    const file = join(dir, path);
    assert.ok(requirePlain(file)?.size > 0, "Missing or empty ." + ext);
    return [ext, sha(file)];
  }));
}

function readManifest(ctx) {
  assert.ok(requirePlain(ctx.manifestPath)?.isFile(), "Missing player manifest");
  const raw = readFileSync(ctx.manifestPath);
  const manifest = JSON.parse(raw.toString("utf8"));
  assert.equal(manifest.version, 1, "Unsupported player manifest");
  assert.equal(manifest.id, ctx.id, "Unexpected player ID");
  assert.deepEqual(manifest.working, working, "Unexpected working paths");
  const revision = createHash("sha256").update(raw).digest("hex");
  return { manifest, revision };
}

export async function create(player, { projectDir, id = randomUUID(), tmlDir, mod = false, signal } = {}) {
  assert.ok(typeof projectDir === "string" && projectDir.trim(), "Expected a project directory");
  const ctx = context(projectDir, id);
  assert.ok(!requirePlain(ctx.dir), "Player ID already exists");
  const draft = snapshot(player);
  drafts.set(draft, { ctx, tmlDir, mod, signal });
  return draft;
}

export function readSavedPlayer(manifestPath) {
  const path = resolve(manifestPath);
  const dir = dirname(path);
  const parent = dirname(dir);
  assert.ok(basename(path) === manifestName && basename(parent) === "players", "Expected a project.player.json path");
  const ctx = context(dirname(parent), basename(dir));
  return { ctx, ...readManifest(ctx) };
}

export async function open(manifestPath, { tmlDir, mod, signal } = {}) {
  const { ctx, manifest, revision } = readSavedPlayer(manifestPath);
  const draft = snapshot(manifest.player);
  drafts.set(draft, { ctx, revision, tmlDir, mod: mod ?? Boolean(manifest.target), signal });
  return draft;
}

function checkRevision(ctx, revision) {
  context(ctx.root, ctx.id);
  if (!revision) {
    assert.ok(!requirePlain(ctx.dir), "Player ID already exists");
    return;
  }
  const current = readManifest(ctx);
  assert.equal(current.revision, revision, "Player manifest changed since opening");
  const workingDir = requirePlain(join(ctx.dir, "working"));
  assert.ok(!workingDir || workingDir.isDirectory(), "Expected a working directory");
  const present = new Set([manifestName]);
  for (const [ext, path] of Object.entries(working)) {
    const file = join(ctx.dir, path);
    const stat = requirePlain(file);
    if (!stat) continue;
    assert.ok(
      stat.isFile() && stat.size > 0 && sha(file) === current.manifest.hashes?.[ext],
      "Working player files changed: " + path,
    );
    present.add(path);
  }
  return { hasWorkingDir: Boolean(workingDir), present };
}

export async function save(player, { lang = "en" } = {}) {
  const draft = drafts.get(player);
  assert.ok(draft, "Expected a player returned by create or open");
  assert.ok(!draft.saving, "Player is already saving");
  const input = snapshot(player);
  const { ctx, mod, signal } = draft;
  signal?.throwIfAborted();
  checkRevision(ctx, draft.revision);
  draft.saving = true;
  let staging;
  let preserveStaging = false;
  try {
    assert.equal(typeof mod, "boolean", "Expected a boolean mod option");
    const target = mod ? await verified(ctx.root) : undefined;
    const tmlDir = draft.tmlDir ?? target?.tmlDir ?? readPaths(ctx.workspace).tmlDir;
    assert.ok(tmlDir, "Missing tModLoader directory");
    if (target) assert.equal(
      realpathSync.native(tmlDir), realpathSync.native(target.tmlDir),
      "Verified artifact uses a different tModLoader directory",
    );
    mkdirSync(ctx.parent, { recursive: true });
    staging = mkdtempSync(join(ctx.parent, ".player-"));
    const next = join(staging, "next");
    const outputPath = join(next, working.plr);
    mkdirSync(dirname(outputPath), { recursive: true });
    const summary = await generate({ tmlDir, target, input, outputPath, signal, tempDir: tmpdir() });
    signal?.throwIfAborted();
    const manifest = {
      version: 1, id: ctx.id, player: input, summary, working, hashes: hashes(next),
      ...(target && { target: { name: target.name, artifactHash: target.artifactHash } }),
    };
    const stagedManifest = join(next, manifestName);
    writeFileSync(stagedManifest, JSON.stringify(manifest, null, 2) + "\n", { flag: "wx" });
    const revision = sha(stagedManifest);
    const current = checkRevision(ctx, draft.revision);
    if (!current) {
      renameSync(next, ctx.dir);
    } else {
      const files = [...Object.values(working), manifestName];
      const previous = join(staging, "previous");
      mkdirSync(join(previous, "working"), { recursive: true });
      for (const file of current.present) copyFileSync(join(ctx.dir, file), join(previous, file));
      const workingDir = join(ctx.dir, "working");
      if (!current.hasWorkingDir) mkdirSync(workingDir);
      const replaced = [];
      try {
        for (const file of files) {
          renameSync(join(next, file), join(ctx.dir, file));
          replaced.push(file);
        }
      } catch (error) {
        try {
          for (const file of replaced.reverse()) {
            const destination = join(ctx.dir, file);
            if (current.present.has(file)) renameSync(join(previous, file), destination);
            else rmSync(destination);
          }
          if (!current.hasWorkingDir) rmdirSync(workingDir);
        } catch (restoreError) {
          preserveStaging = true;
          throw new AggregateError([error, restoreError], "Could not restore player project from " + previous);
        }
        throw error;
      }
    }
    draft.revision = revision;
    let pagePath;
    let warnings;
    try {
      const { renderPlayer } = await import("./render.mjs");
      ({ pagePath, warnings } = await renderPlayer(ctx.manifestPath, { lang, expectedRevision: revision }));
    } catch (error) {
      warnings = ["Player saved. Preview could not be rendered. " + (error instanceof Error ? error.message : String(error))];
    }
    return {
      manifestPath: ctx.manifestPath, plrPath: join(ctx.dir, working.plr),
      tplrPath: join(ctx.dir, working.tplr), summary, pagePath, warnings,
    };
  } finally {
    draft.saving = false;
    if (staging && !preserveStaging) rmSync(staging, { recursive: true, force: true });
  }
}

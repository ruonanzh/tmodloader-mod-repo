import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync,
  symlinkSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { runWorldCommand } from "../tools/world/generate.ts";

const cli = fileURLToPath(new URL("../tools/world/generate.ts", import.meta.url));
const projectPath = "your_mods/example";
const candidateId = "3c73a2c1-2b3e-4150-b26c-b91ef4931a96";
const target = { name: "Example", version: "1.2", artifactHash: "a".repeat(64) };
const worldHashes = {
  wld: createHash("sha256").update("world contents").digest("hex"),
  twld: createHash("sha256").update("mod world contents").digest("hex"),
};

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), "world-cli-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const root = join(cwd, projectPath);
  mkdirSync(root, { recursive: true });
  return { cwd, root };
}

function writeFixtureWorld(dir, fields = {}) {
  writeFileSync(join(dir, "world.wld"), "world contents");
  writeFileSync(join(dir, "world.twld"), "mod world contents");
  writeFileSync(join(dir, "snapshot.json"), JSON.stringify({
    name: "Valley", size: "small", seed: 123, seedText: "123",
    width: 4200, height: 1200, mode: 0, flags: { crimson: false },
    tmlVersion: "v2026.1", gameVersion: "1.4.4.9", ...fields,
  }));
  writeFileSync(join(dir, "survey.json"), "{}");
}

test("generate publishes distinct complete worlds without requiring mod source", async (t) => {
  const { cwd, root } = fixture(t);
  const tmlDir = join(cwd, "tml");
  mkdirSync(tmlDir);
  writeFileSync(join(tmlDir, "tModLoader.dll"), "fixture");
  writeFileSync(join(cwd, ".gamer-agent.local.json"), JSON.stringify({ tmlDir }));
  const seeds = [];
  const receipts = [];
  await runWorldCommand([projectPath, "--count", "2", "--name", "The Valley"], cwd, {
    async createGenerator(dir, project, dependency) {
      assert.equal(dir, tmlDir);
      assert.equal(project, realpathSync.native(root));
      assert.equal(dependency, undefined);
      return async (opts, dir) => {
        assert.deepEqual(readdirSync(dir), []);
        assert.equal(opts.size, "small");
        assert.equal(opts.difficulty, "classic");
        assert.equal(opts.evil, "random");
        assert.equal(opts.name, "The Valley");
        seeds.push(opts.seed);
        writeFixtureWorld(dir, { name: opts.name, seedText: opts.seed });
      };
    },
    renderPreview(dir) {
      writeFileSync(join(dir, "map.png"), "map fixture");
    },
    print: (line) => receipts.push(JSON.parse(line.slice("PASS: World candidate ".length))),
  });
  assert.equal(new Set(seeds).size, 2);
  assert.equal(existsSync(join(root, "src")), false);
  assert.equal(existsSync(join(root, "worlds")), false);
  assert.equal(receipts.length, 2);
  assert.deepEqual(receipts.map(({ seed }) => seed), seeds);
  for (const receipt of receipts) {
    assert.deepEqual(readdirSync(receipt.directory).sort(), [
      "map.png", "snapshot.json", "survey.json", "world.twld", "world.wld",
    ]);
    assert.equal(receipt.directory, join(receipt.directory, "..", receipt.id));
    assert.equal(receipt.map, join(receipt.directory, "map.png"));
    assert.equal(receipt.survey, join(receipt.directory, "survey.json"));
    assert.equal(receipt.spawn, undefined);
    assert.deepEqual(JSON.parse(readFileSync(receipt.snapshot, "utf8")).worldHashes, worldHashes);
  }
});

test("selection keeps mod terrain from the snapshot out of the command output", async t => {
  const { cwd, root } = fixture(t);
  const candidate = join(root, ".preview/candidates", candidateId);
  mkdirSync(candidate, { recursive: true });
  const terrain = {
    tiles: { "Example/Grass": { solid: true, soil: 0, paged: true } },
    walls: { "Example/Plain": {}, "Example/Mosaic": { largeFrames: 2 } },
  };
  writeFixtureWorld(candidate, { target, worldHashes, terrain });
  writeFileSync(join(candidate, "map.png"), "map fixture");
  const output = [];
  await runWorldCommand([projectPath, "--select", candidateId], cwd, { print: line => output.push(line) });
  const manifest = JSON.parse(readFileSync(join(root, "worlds", candidateId, "project.world.json")));
  assert.deepEqual(manifest.terrain, terrain);
  assert.doesNotMatch(output.join(" "), /Example\/Grass/);
});

test("select works without tModLoader and preserves exact source and working copies", (t) => {
  const { cwd, root } = fixture(t);
  const candidate = join(root, ".preview/candidates", candidateId);
  mkdirSync(candidate, { recursive: true });
  writeFixtureWorld(candidate, { target, worldHashes });
  writeFileSync(join(candidate, "map.png"), "map fixture");
  const select = () => spawnSync(process.execPath, [cli, projectPath, "--select", candidateId], { cwd, encoding: "utf8" });
  const first = select();
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stdout, /^PASS: Selected world /);
  assert.equal(first.stdout.trim().split("\n").at(-1), `[Open in World Editor](your_mods/example/worlds/${candidateId}/project.world.json)`);
  const world = join(root, "worlds", candidateId);
  const metadata = JSON.parse(readFileSync(join(world, "project.world.json"), "utf8"));
  const cache = JSON.parse(readFileSync(join(world, "view", "meta.json"), "utf8"));
  assert.equal(cache.sha256, worldHashes.wld);
  assert.equal(cache.bytes, readFileSync(join(world, "working", "world.wld")).length);
  assert.deepEqual(metadata, {
    version: 1, candidateId, name: "Valley", seed: "123", size: "small",
    width: 4200, height: 1200, difficulty: "classic", evil: "corruption",
    gameVersion: "1.4.4.9", tmlVersion: "v2026.1", target,
    original: { wld: "original/world.wld", twld: "original/world.twld" },
    working: { wld: "working/world.wld", twld: "working/world.twld" },
    hashes: worldHashes,
  });
  for (const paths of [metadata.original, metadata.working]) {
    for (const kind of ["wld", "twld"]) {
      assert.deepEqual(readFileSync(join(world, paths[kind])), readFileSync(join(candidate, "world." + kind)));
    }
  }
  writeFileSync(join(world, metadata.working.wld), "working edit");
  const otherId = "aba7f190-4225-4f49-a4a0-462e67a2fdef";
  const other = join(root, ".preview/candidates", otherId);
  mkdirSync(other);
  writeFixtureWorld(other, { target, worldHashes });
  writeFileSync(join(other, "map.png"), "map fixture");
  const next = spawnSync(process.execPath, [cli, projectPath, "--select", otherId], { cwd, encoding: "utf8" });
  assert.equal(next.status, 0, next.stderr);
  assert.ok(next.stdout.includes(`your_mods/example/worlds/${otherId}/project.world.json`));
  assert.equal(readFileSync(join(root, "worlds", otherId, "working/world.wld"), "utf8"), "world contents");
  const second = select();
  assert.notEqual(second.status, 0);
  assert.match(second.stderr, /WORLD_EXISTS/);
  assert.ok(second.stderr.includes(`your_mods/example/worlds/${candidateId}/project.world.json`));
  assert.equal(readFileSync(join(world, metadata.working.wld), "utf8"), "working edit");
  assert.equal(readFileSync(join(world, metadata.original.wld), "utf8"), "world contents");
  assert.equal(readFileSync(join(candidate, "world.wld"), "utf8"), "world contents");
});

test("invalid and incomplete inputs do not write a world", async (t) => {
  const { cwd, root } = fixture(t);
  for (const args of [
    ["--seed", "123", "--count", "2"], ["--size", "tiny"],
    ["--count", "1.5"], ["--count", "11"], ["--select", "../other"],
    ["--select", candidateId, "--mod"], ["--name", ""],
  ]) {
    await assert.rejects(runWorldCommand([projectPath, ...args], cwd), /ARGUMENT/);
  }
  assert.deepEqual(readdirSync(root), []);
  const candidate = join(root, ".preview/candidates", candidateId);
  mkdirSync(candidate, { recursive: true });
  writeFixtureWorld(candidate);
  await assert.rejects(runWorldCommand([projectPath, "--select", candidateId], cwd), /map\.png/);
  assert.equal(existsSync(join(root, "worlds", candidateId)), false);
});

test("--mod requires current validation before creating candidate files", async (t) => {
  const { cwd, root } = fixture(t);
  const tmlDir = join(cwd, "tml");
  mkdirSync(tmlDir);
  writeFileSync(join(tmlDir, "tModLoader.dll"), "fixture");
  writeFileSync(join(cwd, ".gamer-agent.local.json"), JSON.stringify({ tmlDir }));
  await assert.rejects(runWorldCommand([projectPath, "--mod"], cwd), /VALIDATION_REQUIRED.*validate_mod/);
  assert.deepEqual(readdirSync(root), []);
});

test("selection refuses an altered save pair and can be retried with the original bytes", async (t) => {
  const { cwd, root } = fixture(t);
  const candidate = join(root, ".preview/candidates", candidateId);
  mkdirSync(candidate, { recursive: true });
  writeFixtureWorld(candidate, { worldHashes });
  writeFileSync(join(candidate, "map.png"), "map fixture");
  writeFileSync(join(candidate, "world.twld"), "bad world contents");
  const select = () => runWorldCommand([projectPath, "--select", candidateId], cwd, { print() {} });
  await assert.rejects(select(), /CANDIDATE_CHANGED.*world.twld/);
  assert.equal(existsSync(join(root, "worlds", candidateId)), false);
  writeFileSync(join(candidate, "world.twld"), "mod world contents");
  await select();
  assert.ok(existsSync(join(root, "worlds", candidateId, "project.world.json")));
});

test("linked project directories and linked candidate ancestors are refused", async (t) => {
  const { cwd, root } = fixture(t);
  const external = join(cwd, "elsewhere");
  mkdirSync(external);
  symlinkSync(external, join(cwd, "your_mods/linked"), "junction");
  await assert.rejects(runWorldCommand(["your_mods/linked"], cwd), /LINK/);
  symlinkSync(external, join(root, ".preview"), "junction");
  await assert.rejects(runWorldCommand([projectPath, "--select", candidateId], cwd), /LINK/);
  assert.deepEqual(readdirSync(external), []);
});

test("a rejected generation removes its pending files and keeps earlier candidates", async (t) => {
  const { cwd, root } = fixture(t);
  mkdirSync(join(cwd, "tml"));
  writeFileSync(join(cwd, "tml", "tModLoader.dll"), "fixture");
  writeFileSync(join(cwd, ".gamer-agent.local.json"), JSON.stringify({ tmlDir: join(cwd, "tml") }));
  let run = 0;
  await assert.rejects(runWorldCommand([projectPath, "--count", "2"], cwd, {
    async createGenerator() {
      return async (_, dir) => {
        writeFixtureWorld(dir);
        if (++run === 2) throw Error("generation interrupted");
      };
    },
    renderPreview(dir) { writeFileSync(join(dir, "map.png"), "map fixture"); },
    print() {},
  }), /generation interrupted/);
  const published = readdirSync(join(root, ".preview/candidates"));
  assert.equal(published.length, 1);
  assert.match(published[0], /^[a-f0-9-]{36}$/);
});

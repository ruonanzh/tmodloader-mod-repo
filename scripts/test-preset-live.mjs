import assert from "node:assert/strict";
import { cp, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { sha, treeHash } from "../.pi/lib/mod-artifacts.ts";
import { create, open, save } from "../tools/player/edit.mjs";
import { runWorldCommand } from "../tools/world/generate.ts";

const loader = process.env.TERRA_TEST_PRESET_TML_DIR;
const tmlDir = loader && resolve(loader);
const projectPath = "your_mods/preset-fixture";
const fixture = "LabPlayerFixture";

function playerEntries(id, { plrPath, tplrPath }) {
  return {
    [`Presets/Players/${id}.plr`]: sha(plrPath),
    [`Presets/Players/${id}.tplr`]: sha(tplrPath),
  };
}

test("tModLoader packages working player and world saves in isolated builds", {
  skip: !tmlDir,
  timeout: 600_000,
}, async (t) => {
  const { buildPresetMod } = await import("../.pi/lib/presets.ts");
  const { readTmod, verifyPackagedPresets } = await import("../.pi/lib/tml-build.ts");
  const verify = (artifact, entries) => verifyPackagedPresets(artifact, new Map(Object.entries(entries)));
  const workspace = await realpath(await mkdtemp(join(tmpdir(), "tml-preset-test-")));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  const projectDir = join(workspace, projectPath);
  await mkdir(projectDir, { recursive: true });
  await writeFile(join(workspace, ".gamer-agent.local.json"), JSON.stringify({ tmlDir }));
  const options = { projectDir, tmlDir, signal: t.signal };
  const build = (label) => buildPresetMod({ ...options, root: join(workspace, label) });
  const firstPlayer = await save(await create({ name: "Starter" }, { ...options, id: "starter" }));

  const worlds = [];
  await runWorldCommand([projectPath, "--name", "Preset World", "--count", "2"], workspace, {
    print: (line) => worlds.push(JSON.parse(line.slice("PASS: World candidate ".length)).id),
  });
  assert.equal(worlds.length, 2);
  const worldEntries = {};
  for (const id of worlds.sort()) {
    await runWorldCommand([projectPath, "--select", id], workspace, { print() {} });
    for (const ext of ["wld", "twld"]) {
      const file = join(projectDir, "worlds", id, "working", "world." + ext);
      worldEntries[`Presets/Worlds/${id}.${ext}`] = sha(file);
    }
  }

  const firstEntries = { ...playerEntries("starter", firstPlayer), ...worldEntries };
  const projectHash = treeHash(projectDir);
  const pure = await build("pure");
  assert.deepEqual(readTmod(pure.artifact), { name: pure.name, version: pure.version });
  assert.match(pure.name, /^Presets_/);
  assert.deepEqual(pure.players, ["starter"]);
  assert.deepEqual(pure.worlds, worlds);
  verify(pure.artifact, firstEntries);
  assert.deepEqual((await readdir(projectDir)).sort(), [".preview", "players", "worlds"]);
  assert.equal(treeHash(projectDir), projectHash);

  const changed = await open(firstPlayer.manifestPath, options);
  changed.name = "Revised Starter";
  const revisedPlayer = await save(changed);
  const revisedEntries = { ...playerEntries("starter", revisedPlayer), ...worldEntries };
  assert.notEqual(revisedEntries["Presets/Players/starter.plr"], firstEntries["Presets/Players/starter.plr"]);
  const rebuilt = await build("rebuilt");
  assert.equal(rebuilt.name, pure.name);
  assert.notEqual(rebuilt.presetsHash, pure.presetsHash);
  assert.deepEqual(rebuilt.players, ["starter"]);
  verify(rebuilt.artifact, revisedEntries);
  verify(pure.artifact, firstEntries);

  const secondPlayer = await save(await create({ name: "Alternate" }, { ...options, id: "alt" }));
  const mixedEntries = { ...revisedEntries, ...playerEntries("alt", secondPlayer) };
  const sourceDir = join(projectDir, "src", fixture);
  await cp(join(import.meta.dirname, "fixtures", fixture), sourceDir, { recursive: true });
  const sourceHash = treeHash(sourceDir);
  const mixed = await build("mixed");
  assert.deepEqual(readTmod(mixed.artifact), { name: fixture, version: mixed.version });
  assert.deepEqual(mixed.players, ["alt", "starter"]);
  assert.deepEqual(mixed.worlds, worlds);
  verify(mixed.artifact, mixedEntries);
  assert.equal(treeHash(sourceDir), sourceHash);

  const codeOnly = join(workspace, "your_mods", "code-only");
  await cp(sourceDir, join(codeOnly, "src", fixture), { recursive: true });
  await assert.rejects(buildPresetMod({
    ...options, projectDir: codeOnly, root: join(workspace, "code-only"),
  }), /preset/i);

  const buildFile = join(sourceDir, "build.txt");
  await writeFile(buildFile, (await readFile(buildFile, "utf8")) + "\nbuildIgnore = *starter.plr\n");
  await assert.rejects(build("ignored"), /Presets\/Players\/starter\.plr/);
  verify(mixed.artifact, mixedEntries);
});

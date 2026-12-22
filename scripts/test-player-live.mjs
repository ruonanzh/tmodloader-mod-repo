import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { paths } from "../.pi/lib/game-paths.ts";
import { validate } from "../.pi/lib/mod-artifacts.ts";
import { create, open, save } from "../tools/player/edit.mjs";
import { readTwld } from "../tools/world/twld.mjs";

const loader = process.env.TERRA_TEST_PLAYER_TML_DIR;
const tmlDir = loader && resolve(loader);

test("the real loader creates and edits a player preset", {
  skip: !tmlDir,
  timeout: 600_000,
}, async (t) => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "tml-player-test-")));
  t.after(() => rm(root, { recursive: true, force: true }));
  const projectDir = join(root, "your_mods", "project");
  await mkdir(projectDir, { recursive: true });
  const options = { tmlDir, projectDir, id: "starter" };
  const player = await create({
    name: "Starter",
    life: 120,
    maxLife: 140,
    mana: 25,
    maxMana: 40,
    hair: 3,
    hairColor: "#1E3C5A",
    inventory: [{ slot: 0, id: 3507, stack: 1, prefix: 0 }],
    armor: [
      { slot: 0, id: 88, stack: 1, prefix: 0 },
      { slot: 10, id: 89, stack: 1, prefix: 0 },
    ],
    buffs: [{ id: 2, time: 900 }],
  }, options);
  const first = await save(player);
  const manifest = JSON.parse(await readFile(first.manifestPath, "utf8"));
  assert.deepEqual(manifest.summary, first.summary);
  assert.equal(manifest.player.skinColor, undefined);
  assert.equal(first.pagePath, undefined);
  assert.match(first.warnings.join("\n"), /preview.*Terraria/i);
  const vanillaSidecar = readTwld(await readFile(first.tplrPath));
  assert.deepEqual(vanillaSidecar.usedMods, []);
  assert.doesNotMatch(JSON.stringify(vanillaSidecar), /LabPlayer/);
  const original = await readFile(first.plrPath);
  const stale = await open(first.manifestPath, { tmlDir });
  const reopened = await open(first.manifestPath, { tmlDir });
  const observed = first.summary;
  assert.equal(reopened.name, "Starter");
  assert.equal(observed.name, "Starter");
  assert.equal(observed.life, 120);
  assert.equal(observed.maxLife, 140);
  assert.equal(observed.mana, 25);
  assert.equal(observed.maxMana, 40);
  assert.equal(observed.hair, 3);
  assert.deepEqual(observed.hairColor, "#1E3C5A");
  assert.equal(observed.inventory.find((item) => item.slot === 0)?.id, 3507);
  assert.equal(observed.armor.find((item) => item.slot === 0)?.id, 88);
  assert.equal(observed.armor.find((item) => item.slot === 10)?.id, 89);
  assert.equal(observed.buffs.find((buff) => buff.id === 2)?.time, 900);

  const gameDir = process.env.TERRA_TEST_PLAYER_GAME_DIR ?? join(dirname(tmlDir), "Terraria");
  const state = paths(root, "set", { gameDir, tmlDir }, { steamRoots: [], save: root });
  assert.ok(state.ok, state.text);
  const cli = execFileSync(process.execPath, [
    join(import.meta.dirname, "../tools/player/render.mjs"),
    "--player", first.manifestPath, "--lang", "en",
  ], { cwd: root, encoding: "utf8" });
  const expectedPage = join(projectDir, ".preview", "player-starter.modpage.html");
  assert.match(cli, /\[Player Mod Page\]\(your_mods\/project\/\.preview\/player-starter\.modpage\.html\)/);
  const firstHtml = await readFile(expectedPage, "utf8");
  assert.match(firstHtml, /<html[^>]+lang="en"/);
  assert.ok(firstHtml.includes(manifest.summary.skinColor));

  reopened.life = 130;
  const second = await save(reopened, { lang: "zh" });
  assert.equal((await open(second.manifestPath, { tmlDir })).life, 130);
  assert.equal(second.summary.life, 130);
  assert.equal(second.pagePath, expectedPage);
  const editedHtml = await readFile(second.pagePath, "utf8");
  assert.match(editedHtml, /<html[^>]+lang="zh(?:-[^"]+)?"/);
  assert.match(editedHtml, /Starter/);
  assert.match(editedHtml, /130\s*\/\s*140/);
  assert.match(editedHtml, /data:image\/png;base64,/);
  assert.equal(second.plrPath, first.plrPath);
  assert.notDeepEqual(await readFile(second.plrPath), original);
  await assert.rejects(save(stale), /changed since opening/i);

  const beforeFailure = await Promise.all(
    [second.manifestPath, second.plrPath, second.tplrPath].map((file) => readFile(file)),
  );
  reopened.maxLife = 141;
  await assert.rejects(save(reopened), /maxLife must be reachable/);
  assert.deepEqual(await Promise.all(
    [second.manifestPath, second.plrPath, second.tplrPath].map((file) => readFile(file)),
  ), beforeFailure);

  const fixture = "LabPlayerFixture";
  const sourceDir = join(projectDir, "src", fixture);
  await cp(join(import.meta.dirname, "fixtures", fixture), sourceDir, { recursive: true });
  const validated = await validate(projectDir);
  assert.ok(validated.ok, validated.text);

  const modData = [{ mod: fixture, name: "FixturePlayer", data: { nested: { level: 7, label: "fixture" } } }];
  const custom = await create({
    name: "Fixture",
    inventory: [{ slot: 5, mod: fixture, name: "FixtureItem", stack: 3, prefix: 0 }],
    buffs: [{ mod: fixture, name: "FixtureBuff", time: 550 }],
    modData,
  }, { ...options, id: "modded", mod: true });
  const saved = await save(custom);
  assert.equal(saved.pagePath, join(projectDir, ".preview", "player-modded.modpage.html"));
  assert.match(await readFile(saved.pagePath, "utf8"), /FixtureItem/);
  assert.equal(await readFile(second.pagePath, "utf8"), editedHtml);
  const modSidecar = readTwld(await readFile(saved.tplrPath));
  assert.deepEqual(modSidecar.usedMods, [fixture]);
  assert.doesNotMatch(JSON.stringify(modSidecar), /\bLabPlayer\b/);
  assert.deepEqual(modSidecar.modData.find((entry) => entry.name === "FixturePlayer")?.data, modData[0].data);
  assert.deepEqual(saved.summary.modData, modData);
  const item = saved.summary.inventory.find((entry) => entry.slot === 5);
  const buff = saved.summary.buffs.find((entry) => entry.mod === fixture);
  assert.deepEqual([item?.mod, item?.name, item?.stack], [fixture, "FixtureItem", 3]);
  assert.deepEqual([buff?.mod, buff?.name, buff?.time], [fixture, "FixtureBuff", 550]);
});

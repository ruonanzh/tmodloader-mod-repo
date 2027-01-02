// Run from the repo root with a tML directory and an existing scratch directory.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { join, resolve } from "node:path";
import { validate, verified } from "../../.pi/lib/mod-artifacts.ts";
import { install } from "../../.pi/lib/mod-installation.ts";
import { prepare } from "../../.pi/lib/tml-build.ts";
import { open, save } from "../../tools/world/edit.mjs";
import { runWorldCommand } from "../../tools/world/generate.ts";

const [loader, scratch] = process.argv.slice(2);
assert.ok(loader && scratch, "Expected tML and a scratch directory");
const root = realpathSync(mkdtempSync(join(resolve(scratch), "custom-world-")));
console.log(root);
const tmlDir = resolve(loader), repo = resolve(import.meta.dirname, "../..");
const path = "your_mods/sample", project = join(root, path);
const source = join(project, "src/MyMod"), preview = join(project, ".preview");
const saveRoot = join(root, "save"), mods = join(saveRoot, "tModLoader/Mods");
const json = file => JSON.parse(readFileSync(file, "utf8"));
mkdirSync(mods, { recursive: true });
cpSync(join(repo, "scripts/fixtures/CustomWorld"), source, { recursive: true });
writeFileSync(join(root, ".gamer-agent.local.json"), JSON.stringify({
  tmlDir, tmlAssembly: join(tmlDir, "tModLoader.dll"), tmlRoot: mods, tmlBranch: "stable",
}));

await runWorldCommand([path, "--seed", "4828913"], root);
const [id] = readdirSync(join(preview, "candidates"));
await runWorldCommand([path, "--select", id], root);
const manifest = join(project, "worlds", id, "project.world.json");
const base = await open(manifest);
const objects = json(join(repo, "docs/game-data/tile-objects.json"));
const tiles = base.wld.worldTiles.tiles;
for (let x = 98; x <= 130; x++) {
  for (let y = 48; y <= 52; y++) tiles.setTile(x, y, { wallId: 1 });
  tiles.setTile(x, 52, { blockId: 1 });
}
for (const [name, x] of [["Containers", 100], ["WeaponsRack2", 108], ["FoodPlatter", 115]]) {
  const obj = objects["Terraria/" + name];
  obj.styles[0].frames.forEach((row, y) => row.forEach(([frameX, frameY], dx) => {
    tiles.setTile(x + dx, 50 + y, { blockId: obj.id, wallId: 1, frameX, frameY });
  }));
  if (obj.record.kind === "Chest") {
    const items = Array(40).fill(null);
    items[0] = { id: 8, stack: 12, prefix: 0 };
    base.wld.chests.chests.push({ position: { x, y: 50 }, items });
  } else {
    const entities = base.wld.tileEntities.entities;
    entities.push({ type: obj.record.type, id: entities.length, position: { x, y: 50 }, item: { id: 0, stack: 0, prefix: 0 } });
  }
}
tiles.setTile(115, 51, { blockId: 1 });
await save(base);

async function build() {
  const result = await validate(project);
  assert.ok(result.ok, result.text);
  return verified(project);
}

async function check(label, artifact, energy) {
  assert.deepEqual(json(manifest).terrain.tiles["MyMod/CrystalAltar"], {
    coordinateWidth: 16, coordinateHeights: [16, 16], coordinatePadding: 2,
    coordinateFullHeight: 36, drawYOffset: 0,
  });
  const ctx = prepare(tmlDir, join(root, label));
  cpSync(join(manifest, "../working"), join(ctx.save, "Worlds"), { recursive: true });
  copyFileSync(artifact, join(ctx.mods, "MyMod.tmod"));
  writeFileSync(join(ctx.mods, "enabled.json"), '["MyMod"]');
  copyFileSync(join(repo, "reference/effect-tests/config.json"), join(ctx.save, "config.json"));
  const report = join(root, label + ".json");
  ctx.env.TERRA_CUSTOM_WORLD = report;
  await ctx.run(["-modpath", ctx.mods, "-world", join(ctx.save, "Worlds/world.wld"),
    "-ip", "127.0.0.1", "-port", "0", "-noupnp", "-autoshutdown"]);
  assert.deepEqual(json(report), {
    chest: ["SunSword", "SunHelm"], torches: 12, rack: "SunSword", plate: "StarCake",
    food: true, heal: 35, wall: "CrystalWall", cells: 8, energy: [energy, 80],
  });
  console.log("PASS", label);
}

const initial = await build();
execFileSync(process.execPath, [join(repo, "tools/world/export-objects.ts"), path], { cwd: root });
for (const file of ["store-mod-items.mjs", "place-interactive-furniture.mjs"]) {
  const example = readFileSync(join(repo, "tools/world/examples", file), "utf8");
  writeFileSync(join(preview, file), example.replaceAll("../../../tools/", pathToFileURL(join(repo, "tools")).href + "/"));
  execFileSync(process.execPath, [join(preview, file), manifest], { cwd: root, stdio: "inherit" });
}
await check("initial", initial.artifact, 50);
const world = await open(manifest);
world.twld.tileEntities.find(e => e.mod === "MyMod" && e.X === 120).data.energy = 75;
await save(world);
const buildFile = join(source, "build.txt");
writeFileSync(buildFile, readFileSync(buildFile, "utf8").replace("version = 0.1", "version = 0.2"));
const updated = await build();
assert.notEqual(updated.artifactHash, initial.artifactHash);
const installed = await install(project, { save: saveRoot });
assert.ok(installed.ok, installed.text);
assert.equal(installed.name, "MyMod");
assert.equal(installed.installedPath, join(mods, "MyMod.tmod"));
await check("rebuilt", installed.installedPath, 75);

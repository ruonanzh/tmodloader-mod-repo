import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { deflateRawSync } from "node:zlib";
import { tmodString as string } from "./fixtures/tmod.mjs";
import * as tml from "../.pi/lib/tml-build.ts";

function temporary(t) {
  const root = mkdtempSync(join(tmpdir(), "tml-resources-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

function integer(value) {
  const bytes = Buffer.alloc(4);
  bytes.writeInt32LE(value);
  return bytes;
}

function packageBytes(entries, modName = "LabPresets") {
  const table = [],
    data = [];
  for (const [name, bytes, compress] of entries) {
    const stored = compress ? deflateRawSync(bytes) : bytes;
    table.push(string(name), integer(bytes.length), integer(stored.length));
    data.push(stored);
  }
  const payload = Buffer.concat([
    string(modName),
    string("0.1"),
    integer(entries.length),
    ...table,
    ...data,
  ]);
  return Buffer.concat([
    Buffer.from("TMOD"),
    string("2026.1.0"),
    createHash("sha1").update(payload).digest(),
    Buffer.alloc(256),
    integer(payload.length),
    payload,
  ]);
}

const player = "Presets/Players/Hero.plr";
const world = `Presets/Worlds/${"Lake".repeat(32)}.wld`;
const playerBytes = Buffer.from([0, 15, 255, 128, 0, 92]);
const worldBytes = Buffer.alloc(3000, 205);
const expected = new Map(
  [
    [player, playerBytes],
    [world, worldBytes],
  ].map(([name, bytes]) => [
    name,
    createHash("sha256").update(bytes).digest("hex"),
  ]),
);

test("verifies stored and compressed preset bytes by their exact package names", (t) => {
  const artifact = join(temporary(t), "LabPresets.tmod");
  writeFileSync(
    artifact,
    packageBytes([
      ["LabPresets.dll", Buffer.from("unrelated")],
      [world, worldBytes, true],
      ["Presets/README.txt", Buffer.from("other mod resource")],
      [player, playerBytes],
    ]),
  );
  assert.deepEqual(tml.readTmod(artifact), {
    name: "LabPresets",
    version: "2026.1.0",
  });
  tml.verifyPackagedPresets(artifact, expected);
});

test("rejects a missing, changed, or unexpected preset despite a valid package hash", (t) => {
  const artifact = join(temporary(t), "LabPresets.tmod");
  writeFileSync(artifact, packageBytes([[player, playerBytes]]));
  assert.throws(
    () => tml.verifyPackagedPresets(artifact, expected),
    /Missing packaged preset: Presets\/Worlds\//,
  );

  const changed = Buffer.from(worldBytes);
  changed[100] = 0;
  writeFileSync(
    artifact,
    packageBytes([
      [player, playerBytes],
      [world, changed, true],
    ]),
  );
  assert.throws(
    () => tml.verifyPackagedPresets(artifact, expected),
    /Packaged preset bytes differ: Presets\/Worlds\//,
  );

  const extra = "Presets/players/Other.plr";
  writeFileSync(
    artifact,
    packageBytes([
      [player, playerBytes],
      [world, worldBytes, true],
      [extra, playerBytes],
    ]),
  );
  assert.throws(
    () => tml.verifyPackagedPresets(artifact, expected),
    /Unexpected packaged preset: Presets\/players\/Other\.plr/,
  );
});

for (const existing of [true, false]) {
  test(`prepares an isolated build source ${existing ? "with" : "without"} a source directory`, async (t) => {
    const base = temporary(t);
    const tmlDir = join(base, "game");
    const sourceDir = join(base, "project", "LabPresets");
    const root = join(base, "build");
    for (const dir of ["Libraries", "Content"])
      mkdirSync(join(tmlDir, dir), { recursive: true });
    for (const file of [
      "tModLoader.dll",
      "tModLoader.deps.json",
      "tModLoader.runtimeconfig.json",
      "tMLMod.targets",
    ])
      writeFileSync(join(tmlDir, file), "");
    if (existing) {
      mkdirSync(sourceDir, { recursive: true });
      writeFileSync(join(sourceDir, "Fixture.cs"), "source");
    }

    const prepared = new Error("Preparation finished before spawn");
    await assert.rejects(
      tml.buildTml({
        tmlDir,
        ...(existing ? { sourceDir } : { name: "LabPresets" }),
        root,
        prepareSource(src) {
          assert.equal(src, join(root, "src", "LabPresets"));
          const fixture = join(src, "Fixture.cs");
          if (existing) assert.equal(readFileSync(fixture, "utf8"), "source");
          else assert.equal(existsSync(fixture), false);
          writeFileSync(fixture, "staged");
          throw prepared;
        },
      }),
      (error) => error === prepared,
    );
    const original = join(sourceDir, "Fixture.cs");
    if (existing) assert.equal(readFileSync(original, "utf8"), "source");
    else assert.equal(existsSync(sourceDir), false);
    assert.equal(existsSync(join(root, "status.json")), false);
  });
}

test("client texture checks use the built package, including converted images", async (t) => {
  const { checkTextures } = await import("../.pi/lib/mod-artifacts.ts");
  const file = join(temporary(t), "LabPresets.tmod");
  const entries = ["NPCs/Boar.rawimg", "Art/Guide.png", "Art/Guide_Head.xnb", "NPCs/Fish.cs"];
  writeFileSync(file, packageBytes(entries.map(name => [name, Buffer.from("data")])));
  const keys = new Set();
  tml.readTmod(file, undefined, keys);
  const required = (name, kind = "NPC") => ({key: "LabPresets/" + name, at: "Art.cs:3", kind});
  const warnings = [];
  const errors = checkTextures([
    required("NPCs/Boar"), required("Art/Guide"), required("Art/Guide_Head", "NPC head"),
    required("NPCs/boar"), required("NPCs/Fish"), required("NPCs/Boar_Head_Boss", "boss head")
  ], keys, warnings);
  assert.deepEqual(errors, [
    "Art.cs:3 Missing NPC texture: LabPresets/NPCs/Fish",
    "Art.cs:3 Missing boss head texture: LabPresets/NPCs/Boar_Head_Boss",
  ]);
  assert.deepEqual(warnings, ["Art.cs:3 texture case mismatch LabPresets/NPCs/boar"]);
});

test("header and resource table use UTF-8 byte counts across the 7-bit boundary", t => {
  const file = join(temporary(t), "long.tmod");
  for (const name of ["A".repeat(127), "B".repeat(128), "C".repeat(129), "D".repeat(255), "\u754c".repeat(160)]) {
    writeFileSync(file, packageBytes([[player, playerBytes, false]], name));
    assert.equal(tml.readTmodName(file), name);
    assert.equal(tml.readTmod(file, new Map([[player, expected.get(player)]])).name, name);
  }
  const prefix = packageBytes([]).subarray(0, 5 + "2026.1.0".length + 280);
  for (const bytes of [[128], [255,255,255,255,255], [128,1,65]]) {
    writeFileSync(file, Buffer.concat([prefix, Buffer.from(bytes)]));
    assert.equal(tml.readTmodName(file), undefined);
    assert.throws(() => tml.readTmod(file));
  }
});

test("a long Workshop identity keeps its full stem in a conflict suggestion", async t => {
  const { newModNameConflict } = await import("../.pi/lib/mod-installation.ts");
  const root = temporary(t);
  const mod = join(root, "your_mods", "test");
  const name = "Long" + "A".repeat(124);
  const tmlRoot = join(root, "Mods");
  const tmlWorkshopDir = join(root, "Workshop");
  mkdirSync(join(mod, "src", name), { recursive: true });
  mkdirSync(tmlRoot);
  mkdirSync(tmlWorkshopDir);
  writeFileSync(join(root, "tModLoader.dll"), "fixture");
  writeFileSync(join(root, ".gamer-agent.local.json"), JSON.stringify({
    tmlDir: root, tmlAssembly: join(root, "tModLoader.dll"), tmlRoot, tmlWorkshopDir, tmlBranch: "stable",
  }));
  writeFileSync(join(tmlWorkshopDir, "other.tmod"), packageBytes([], name));
  assert.equal(newModNameConflict(mod)?.suggestedName, name + "_pimod");
});

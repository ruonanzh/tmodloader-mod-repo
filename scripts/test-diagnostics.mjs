import test from "node:test";
import assert from "node:assert/strict";
import { diagnose, checkManifest } from "../.pi/lib/tml-diagnostics.ts";
import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
test("manifest line and reference checks", () => {
  assert.match(checkManifest("# header\n\nversion = v1")[0], /build.txt:3/);
  assert.deepEqual(
    checkManifest("version = 1.2\nweakReferences = Optional"),
    [],
  );
  assert.match(
    checkManifest("modReferences = A@1.0\nweakReferences = A").join(" "),
    /duplicate/,
  );
  assert.match(checkManifest("weakReferences = A@v1")[0], /version/);
});
const { TML_DIAGNOSTIC_CASES: cases, TML_DIAGNOSTIC_DIR: tml } = process.env;
test("diagnostics launches only the bundled helper, without building", { skip: !tml }, async (t) => {
  const launches = [];
  const spawn = ChildProcess.prototype.spawn;
  t.mock.method(ChildProcess.prototype, "spawn", function (options) {
    if (/^dotnet(?:\.exe)?$/i.test(basename(options.file))) {
      assert.equal(basename(options.args[1]), "check.dll");
      launches.push(options.args.slice(1));
    }
    return spawn.call(this, options);
  });
  const root = join("reference", "example_mod", "clay_recipe", "src", "EarthToClay");
  const { errors } = await diagnose(root, ["build.txt", "EarthToClay.cs"], tml);
  assert.deepEqual(errors, []);
  assert.equal(launches.length, 1);
});

for (const [name, code] of Object.entries({
  clean: "",
  repair: "",
  missing: "missing texture",
  case: "texture case",
  extension: "omit .png",
  legacy: "SetDefault",
  version: "version",
  noTooltip: "missing key",
  placeholder: "placeholder",
  unclosed: "HJSON",
  truncated: "",
  unregistered: "",
})) {
  test("mod diagnostics " + name, { skip: !cases || !tml }, async () => {
    const root = join(cases, name, "LabClay");
    const list = readdirSync(root, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) =>
        join(e.parentPath, e.name)
          .slice(root.length + 1)
          .replaceAll("\\", "/"),
      );
    const digest = () =>
      list.map((p) =>
        createHash("sha256")
          .update(readFileSync(join(root, p)))
          .digest("hex"),
      );
    const before = digest();
    const { warnings, errors } = await diagnose(root, list, tml);
    assert.deepEqual(digest(), before);
    assert.equal(errors.length, name === "unclosed" ? 1 : 0, errors.join());
    const all = warnings.concat(errors);
    assert.equal(all.length, code ? 1 : 0, all.join());
    if (code) assert.ok(all[0].includes(code), all[0]);
  });
}

test("art diagnostics report only clear omissions in default drawing and placement", { skip: !tml }, async (t) => {
  const { mkdtempSync, rmSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const root = mkdtempSync(join(tmpdir(), "DrawTest"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const name = basename(root);
  const files = {
    "build.txt": "version = 1.0",
    "Crown_Head.png": "",
    "Custom.png": "",
    "Custom_Wings.png": "",
    "Art.cs": `namespace ${name};
class Bee : ModMount { void SetStaticDefaults() { MountData.totalFrames = 11; MountData.playerYOffsets = new int[11]; } }
class Rabbit : ModMount { void SetStaticDefaults() {
  if (!Main.dedServ) { MountData.textureWidth = back.Width(); MountData.textureHeight = back.Height(); }
  MountData.totalFrames = 7; MountData.playerYOffsets = offsets;
} }
class Bat : ModMount { void SetStaticDefaults() { Configure(MountData); } }
[AutoloadEquip(EquipType.Head, EquipType.Body)] class Crown : ModItem { }
[AutoloadEquip(EquipType.Wings)] class Wings : ModItem { public override string Texture => "${name}/Custom"; }
[AutoloadEquip(EquipType.Head)] class Dynamic : ModItem { public override string Texture => GetPath(); }
class Fox : ModNPC { void FindFrame(int h) { NPC.frame.Y += h; } }
class Idle : ModNPC { void FindFrame(int h) { NPC.frame.Y = 0; NPC.frameCounter++; } }
class Walk : ModNPC { void SetStaticDefaults() { Main.npcFrameCount[Type] = Main.npcFrameCount[3]; } void FindFrame(int h) { NPC.frame.Y += h; } }
class Spirit : ModProjectile { void AI() { Projectile.frame = (Projectile.frame + 1) % 6; } }
class Ball : ModProjectile { void AI() { Projectile.frame++; } bool PreDraw() => false; }
class Arrow : ModProjectile { void SetStaticDefaults() { Main.projFrames[Type] = 3; } void AI() { Projectile.frame++; } }
class Spark : ModProjectile { void SetStaticDefaults() { Main.projFrames[ModContent.ProjectileType<Spark>()] = 3; } void AI() { Projectile.frame++; } }
class Custom : ModNPC { void FindFrame(int h) { NPC.frame.Y += h; } bool PreDraw() => false; }
class Hover : ModMount { void SetStaticDefaults() { var data = MountData; MountData.buff = 1; Configure(data); } }
class Table : ModTile { void SetStaticDefaults() { TileObjectData.newTile.CopyFrom(TileObjectData.Style3x2); TileObjectData.addTile(Type); } }
class Painting : ModTile { void SetStaticDefaults() { Main.tileFrameImportant[Type] = true; TileObjectData.newTile.Width = 4; TileObjectData.newTile.RandomStyleRange = 3; TileObjectData.addTile(Type); } }
class Block : ModTile { void SetStaticDefaults() { TileObjectData.newTile.CopyFrom(TileObjectData.Style1x1); TileObjectData.addTile(Type); } }`,
  };
  for (const [file, text] of Object.entries(files)) writeFileSync(join(root, file), text);
  const { warnings, errors } = await diagnose(root, Object.keys(files), tml);
  assert.deepEqual(errors, []);
  const art = warnings.filter(w => !w.includes("missing display name"));
  assert.equal(art.length, 5, art.join("\n"));
  for (const pattern of [/Bee.*textureWidth.*textureHeight/, /Crown_Body.png/, /Fox.*npcFrameCount/, /Spirit.*projFrames/, /Table.*tileFrameImportant/]) {
    assert.ok(art.some(w => /^Art.cs:\d+ /.test(w) && pattern.test(w)), art.join("\n"));
  }
});

test("warn for explicit zero mount dimensions and disabled multi-tile frames", { skip: !tml }, async (t) => {
  const { mkdtempSync, rmSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const root = mkdtempSync(join(tmpdir(), "DrawValues"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(join(root, "build.txt"), "version = 1.0");
  const mount = (name, width, height, extra = "") => `
    class ${name} : ModMount { void SetStaticDefaults() {
      MountData.totalFrames = 2;
      MountData.playerYOffsets = new int[2];
      MountData.textureWidth = ${width};
      MountData.textureHeight = ${height};
      ${extra}
    } }`;
  const tile = (name, width, extra = "") => `
    class ${name} : ModTile { void SetStaticDefaults() {
      Main.tileFrameImportant[Type] = false;
      ${extra}
      TileObjectData.newTile.Width = ${width};
      TileObjectData.addTile(Type);
    } }`;
  writeFileSync(join(root, "Values.cs"), [
    mount("Bee", 0, 638),
    mount("Bird", 78, 0),
    mount("Client", 0, 638, "if (!Main.dedServ) MountData.textureWidth = back.Width();"),
    tile("Painting", 4),
    tile("Block", 1),
    tile("Table", 3, "Main.tileFrameImportant[Type] = true;"),
  ].join("\n"));
  const { errors, warnings } = await diagnose(root, ["build.txt", "Values.cs"], tml);
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings.map(w => w.split(" ")[1]), ["Bee", "Bird", "Painting"]);
  assert.match(warnings[0], /textureWidth/);
  assert.doesNotMatch(warnings[0], /textureHeight/);
  assert.match(warnings[1], /textureHeight/);
  assert.match(warnings[2], /tileFrameImportant/);
});

test("required client textures follow namespace, Name, Texture and head attributes", { skip: !tml }, async (t) => {
  const { mkdtempSync, rmSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const root = mkdtempSync(join(tmpdir(), "ArtKeys"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const mod = basename(root);
  writeFileSync(join(root, "build.txt"), "version = 1.0");
  const source = `using Terraria.ModLoader; namespace ${mod} { namespace NPCs {
[AutoloadBossHead] class BoarBoss : ModNPC { public override bool PreDraw() => false; }
[AutoloadHead] class Guide : ModNPC { public override string Texture => "${mod}/Art/Guide"; }
[AutoloadHead] class Elder : ModNPC { public override string Texture => GetPath(); public override string HeadTexture => "${mod}/Icons/Elder"; }
[Terraria.ModLoader.AutoloadBossHead] class Worm : ModNPC { public override string Name => "Sand"; public override string BossHeadTexture { get { return "${mod}/Map/Worm"; } } }
class Beast : ModNPC { void SetDefaults() { NPC.boss = true; } }
class Shot : ModProjectile { public override string Texture => "${mod}/Art/Shot"; }
class Ore : ModTile {}
class Jewel : ModItem { const string Alias = "Diamond"; public override string Name => Alias; }
class Dart : ModProjectile { const string Art = "${mod}/Art/Dart"; public override string Texture => Art; }
class Agent : ModNPC { public override string Texture => $"{Mod.Name}/Dynamic"; }
[AutoloadBossHead] class Cloud : ModNPC { public override string BossHeadTexture => FindHead(); }
class Brick : ModWall {}
class Speed : ModBuff {}
class Wand : ModItem {}
[AutoloadBossHead] class Original : ModNPC { public override string Texture => "Terraria/Images/NPC_1"; }
class Imported : ModBuff { public override string Texture => "OtherMod/Buff"; }
class Dynamic : ModNPC { public override string Texture => Choose(); }
class Named : ModNPC { public override string Name => Choose(); }
class Drawn : ModProjectile { public override void AutoStaticDefaults() {} }
[Autoload(false)] class Disabled : ModNPC {}
[Autoload(Side = ModSide.Server)] class Server : ModNPC {}
class Conditional : ModTile { public override bool IsLoadingEnabled(Mod mod) => false; }
abstract class Template : ModProjectile {}
partial class Partial : ModNPC {}
class Constructed : ModNPC { public Constructed(int id) {} }
class Ride : ModMount {}
class Options : GlobalNPC {}
} }`;
  writeFileSync(join(root, "Different.cs"), source);
  const check = async () => (await diagnose(root, ["build.txt", "Different.cs"], tml)).requiredTextures;
  const keys = await check();
  assert.deepEqual(keys.map(({kind, key}) => [kind, key.slice(mod.length + 1)]), [
    ["NPC", "NPCs/BoarBoss"], ["boss head", "NPCs/BoarBoss_Head_Boss"],
    ["NPC", "Art/Guide"], ["NPC head", "Art/Guide_Head"], ["NPC head", "Icons/Elder"],
    ["NPC", "NPCs/Sand"], ["boss head", "Map/Worm"], ["NPC", "NPCs/Beast"],
    ["projectile", "Art/Shot"], ["tile", "NPCs/Ore"],
    ["item", "NPCs/Diamond"], ["projectile", "Art/Dart"], ["NPC", "NPCs/Cloud"],
    ["wall", "NPCs/Brick"],
    ["buff", "NPCs/Speed"], ["item", "NPCs/Wand"],
  ]);
  assert.equal(keys[0].at, "Different.cs:2");
  writeFileSync(join(root, "build.txt"), "version = 1.0\nbuildIgnore = *.png, Diff*.cs");
  assert.deepEqual(await check(), []);
  writeFileSync(join(root, "build.txt"), "version = 1.0\nbuildIgnore = *.png");
  assert.deepEqual(await check(), keys);
  writeFileSync(join(root, "build.txt"), "version = 1.0\nside = Server");
  assert.deepEqual(await check(), []);
  writeFileSync(join(root, "build.txt"), "version = 1.0");
  writeFileSync(join(root, "Different.cs"), source + "\nclass Custom : Mod { public override IContentSource CreateDefaultContentSource() => CustomAssets(); }");
  assert.deepEqual(await check(), []);
});

test("ignored files, user-defined base types and aliases do not require tML assets", {skip: !tml}, async t => {
  const { mkdtempSync, rmSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const root = mkdtempSync(join(tmpdir(), "Types"));
  t.after(() => rmSync(root, {recursive:true,force:true}));
  const mod = basename(root);
  const files = {
    "Types.cs": `namespace ${mod}; class Helper : ModItem {} class Foreign : Other.ModNPC {} class Boss : Terraria.ModLoader.ModNPC {}`,
    "Local.cs": `namespace ${mod}; class ModItem {}`,
    "Alias.cs": `using ModTile = Other.Custom; namespace ${mod}; class HelperTile : ModTile {}`,
    "Real.cs": `using Terraria.ModLoader; namespace ${mod}; class Shot : ModProjectile {}`,
  };
  for (const [file, value] of Object.entries(files)) writeFileSync(join(root,file),value);
  const check = async () => {
    const r = await diagnose(root, readdirSync(root), tml);
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.requiredTextures.map(t => t.key).sort(), [mod + "/Boss", mod + "/Shot"]);
    assert.doesNotMatch(r.warnings.join(" "), /Helper|Foreign/);
  };
  writeFileSync(join(root,"build.txt"),"buildIgnore = *.cs\nbuildIgnore = en-US.hjson");
  writeFileSync(join(root,"en-US.hjson"),"{broken");
  await check();
  rmSync(join(root,"build.txt"));
  rmSync(join(root,"en-US.hjson"));
  await check();
});

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { validate } from "../../.pi/lib/mod-artifacts.ts";

const [loader, scratch] = process.argv.slice(2);
const tmlDir = resolve(loader);
const root = mkdtempSync(join(resolve(scratch), "objects-"));
const project = join(root, "your_mods", "furniture");
const src = join(project, "src", "Studio");
const cli = resolve(import.meta.dirname, "../../tools/world/export-objects.ts");
console.log(root);
mkdirSync(src, { recursive: true });
writeFileSync(
  join(root, ".gamer-agent.local.json"),
  JSON.stringify({ tmlDir, tmlAssembly: join(tmlDir, "tModLoader.dll") }),
);
writeFileSync(
  join(src, "build.txt"),
  "displayName = Studio\nauthor = Lab\nversion = 0.1\n",
);

for (const width of [2, 3]) {
  writeFileSync(
    join(src, "Studio.cs"),
    `
using Terraria;
using Terraria.ID;
using Terraria.Enums;
using Terraria.ModLoader;
using Terraria.ObjectData;
namespace Studio;
public sealed class Studio : Mod {}
public sealed class Seat : ModTile {
    public override string Texture => "Terraria/Images/Tiles_15";
    public override void SetStaticDefaults() {
        Main.tileFrameImportant[Type] = true;
        var data = TileObjectData.newTile;
        data.CopyFrom(TileObjectData.Style2x2);
        data.Width = ${width};
        data.CoordinateHeights = new[] { 16, ${width === 2 ? 18 : 16} };
        data.StyleHorizontal = true;
        data.StyleMultiplier = 2;
        data.StyleWrapLimit = 0;
        data.Direction = TileObjectDirection.PlaceLeft;
        TileObjectData.newAlternate.CopyFrom(data);
        TileObjectData.newAlternate.Direction = TileObjectDirection.PlaceRight;
        TileObjectData.addAlternate(1);
        TileObjectData.addTile(Type);
    }
}
public sealed class SeatItem : ModItem {
    public override string Texture => "Terraria/Images/Item_36";
    public override void SetDefaults() => Item.DefaultToPlaceableTile(ModContent.TileType<Seat>(), ${width});
}
${width === 2 ? 'public sealed class Brick : ModTile { public override string Texture => "Terraria/Images/Tiles_1"; }' : ""}
`,
  );
  const build = await validate(project);
  assert.ok(build.ok, build.text);
  execFileSync(process.execPath, [cli, "your_mods/furniture"], {
    cwd: root,
    stdio: "inherit",
  });
  const text = readFileSync(
    join(project, ".preview", "tile-objects.json"),
    "utf8",
  );
  const data = JSON.parse(text);
  assert.deepEqual(
    Object.keys(data).sort(),
    width === 2 ? ["Studio/Brick", "Studio/Seat"] : ["Studio/Seat"],
  );
  if (width === 2) assert.deepEqual(data["Studio/Brick"].styles, []);
  const seat = data["Studio/Seat"];
  assert.deepEqual(seat.items, [{ name: "Studio/SeatItem", style: width }]);
  assert.deepEqual(
    seat.styles.map((s) => s.style),
    [0, 0, width, width],
  );
  for (const s of seat.styles) {
    assert.equal(s.width, width);
    assert.equal(s.height, 2);
    assert.equal(s.coordinateWidth, 16);
    assert.deepEqual(s.coordinateHeights, [16, width === 2 ? 18 : 16]);
    assert.equal(s.coordinatePadding, 2);
    assert.equal(s.direction, s.alternate ? "PlaceRight" : "PlaceLeft");
    for (let y = 0; y < 2; y++)
      for (let x = 0; x < width; x++)
        assert.deepEqual(s.frames[y][x], [
          (width * (2 * s.style + s.alternate) + x) * 18,
          y * 18,
        ]);
  }
  writeFileSync(join(root, `width-${width}.json`), text);
  console.log("PASS", width, seat.id, seat.styles.length);
}

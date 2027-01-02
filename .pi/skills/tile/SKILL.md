---
name: tile
description: Create or modify Terraria blocks, background walls, furniture and crafting stations with tModLoader. Covers placeable items, tile styles, placement rules, drops, interaction and wiring.
---

# Tiles and furniture

Use `ModTile` for a new foreground block or piece of furniture.
Use `GlobalTile` to change the behavior of existing tiles.
Use `ModWall` or `GlobalWall` for background walls.
For new-world placement, follow [world generation](../world-generation/SKILL.md).

## Find a matching tile

Look up the tile and placing item in the [game data index](../../../docs/game-data/INDEX.md).

Use [tile-objects.json](../../../docs/game-data/tile-objects.json)
to find vanilla furniture dimensions, styles, directions,
frames and anchors.

See [placement data](../../../docs/game-data/INDEX.md#reading-furniture-placement-data)
for the field definitions.

Use `inspect_game_api` and `inspect_game_code` for behavior,
interaction, drops and details that the tables do not cover.

Check whether the requested change applies to all styles or just one style.
For sprite changes and layout, see [terrain and walls](../2d-tile/SKILL.md) or [furniture](../2d-furniture/SKILL.md).

## Create a tile and its placing item

Set shared properties in `SetStaticDefaults()`.
For a solid terrain block, check `Main.tileSolid`, framing or merge behavior, dust and mining requirements.
For furniture, set `Main.tileFrameImportant[Type]` and register the footprint, placement origin, anchors and sprite frames with `TileObjectData`.
When the sprite uses a vanilla layout, copy the matching
vanilla TileObjectData.

For a custom layout, choose a suitable template and adjust
the coordinate width, row heights and padding.

Furniture with the same footprint can have different
sprite layouts.

Check the styles, alternates and random variants
against the available textures.

Set the required fields before `TileObjectData.addTile(Type)`.

```csharp
// Example: a new altar that uses the Tiles_26 layout.
TileObjectData.newTile.CopyFrom(
    TileObjectData.GetTileData(TileID.DemonAltar, 0)
);
```

This workbench uses vanilla sprites and qualifies as a vanilla workbench for nearby recipes.
The placing item uses style zero.

```csharp
using Microsoft.Xna.Framework;
using Terraria;
using Terraria.ID;
using Terraria.ModLoader;
using Terraria.ObjectData;

namespace MyMod.Tiles;

public sealed class TrailWorkbench : ModTile
{
    public override string Texture => $"Terraria/Images/Tiles_{TileID.WorkBenches}";

    public override void SetStaticDefaults()
    {
        Main.tileFrameImportant[Type] = true;
        Main.tileSolidTop[Type] = true;
        Main.tileNoAttach[Type] = true;
        Main.tileTable[Type] = true;
        AdjTiles = new int[] { TileID.WorkBenches };
        DustType = DustID.WoodFurniture;

        TileObjectData.newTile.CopyFrom(TileObjectData.GetTileData(TileID.WorkBenches, 0));
        TileObjectData.addTile(Type);
        RegisterItemDrop(ModContent.ItemType<TrailWorkbenchItem>(), 0);
        AddMapEntry(new Color(127, 88, 53), CreateMapEntryName());
    }
}

public sealed class TrailWorkbenchItem : ModItem
{
    public override string Texture => $"Terraria/Images/Item_{ItemID.WorkBench}";

    public override void SetDefaults()
    {
        Item.DefaultToPlaceableTile(ModContent.TileType<TrailWorkbench>(), 0);
        Item.width = 28;
        Item.height = 14;
    }
}
```

Use the [localization skill](../localization/SKILL.md) for the item's display name and the tile's map entry.
Use the [recipe skill](../recipe/SKILL.md) if players should craft the placing item.
For multiple styles, verify `Item.placeStyle`, the style's texture region and the registered drop together.
Use `GetItemDrops()` when the item or quantity depends on game state.

### A wall painting

Example: a 4 × 3 painting with one design.

Use the wall placement template. A painting needs
a background wall and can hang above the floor.

```csharp
using Microsoft.Xna.Framework;
using Terraria;
using Terraria.DataStructures;
using Terraria.ID;
using Terraria.ModLoader;
using Terraria.ObjectData;

namespace MyMod.Tiles;

public sealed class RoyalPainting : ModTile
{
    public override void SetStaticDefaults()
    {
        Main.tileFrameImportant[Type] = true;
        Main.tileNoAttach[Type] = true;
        TileID.Sets.FramesOnKillWall[Type] = true;

        TileObjectData.newTile.CopyFrom(TileObjectData.Style3x3Wall);
        TileObjectData.newTile.Width = 4;
        TileObjectData.newTile.Height = 3;
        TileObjectData.newTile.Origin = new Point16(1, 1);
        TileObjectData.addTile(Type);

        AddMapEntry(new Color(180, 130, 55));
    }
}
```

The vanilla `Painting4X3` tile selects one of nine
random designs. The example uses one design.

Use `RandomStyleRange` when the sprite sheet
contains multiple random variants.

See [furniture art](../2d-furniture/SKILL.md#furniture-art-generation)
for the tile sheet and inventory icon.

## Terrain framing

Match the tile or wall settings to the sprite sheet layout.
A new ModTile or ModWall has its own type.
Reusing a texture does not copy its framing behavior.

Use the [terrain data](../../../docs/game-data/INDEX.md#terrain-framing)
to identify the vanilla layout.
Adapt the following examples to your tile.

Example — a new solid block with the Gray Brick layout.

```csharp
using Terraria;
using Terraria.ModLoader;

namespace MyMod.Tiles;

public sealed class CrystalBrick : ModTile
{
    public override void SetStaticDefaults()
    {
        Main.tileSolid[Type] = true;
        Main.tileBlockLight[Type] = true;
    }
}
```

Terraria selects the frames from neighboring tiles.
Set merge rules according to the requested behavior.

Example — use the Smooth Marble Block layout.

```csharp
public override void SetStaticDefaults()
{
    Main.tileSolid[Type] = true;
    Main.tileBlockLight[Type] = true;
    Main.tileLargeFrames[Type] = Main.tileLargeFrames[TileID.MarbleBlock];
}
```

Use the matching vanilla TileID for the frame pattern.
This setting controls texture variants.
Configure connections to other materials separately.

Example — connect a new crystal block to other blocks of the same type.

```csharp
using Terraria;
using Terraria.ID;
using Terraria.ModLoader;

namespace MyMod.Tiles;

public sealed class FrostCrystal : ModTile
{
    public override void SetStaticDefaults()
    {
        Main.tileSolid[Type] = true;
        Main.tileBlockLight[Type] = true;
        TileID.Sets.GemsparkFramingTypes[Type] = Type;
    }

    public override bool TileFrame(
        int i, int j, ref bool resetFrame, ref bool noBreak)
    {
        Framing.SelfFrame8Way(i, j, Main.tile[i, j], resetFrame);
        return false;
    }
}
```

Use `Framing.SelfFrame8Way` for the Crystal Block or Gemspark Block layout.
Return false after setting the frame to stop default framing.

Example — a new grass tile on dirt with a single-page sheet.

```csharp
public override void SetStaticDefaults()
{
    Main.tileSolid[Type] = true;
    Main.tileBlockLight[Type] = true;
    TileID.Sets.Grass[Type] = true;
    Main.tileMerge[TileID.Dirt][Type] = true;
}
```

Use `GrassSpecial` for grass on mud.
For another base material, check `NeedsGrassFraming` and `NeedsGrassFramingDirt`.
Grass settings can also affect placement and mining.
Implement spreading separately when requested.

## Continuous terrain textures

For a 4 × 4 sheet from [terrain block generation](../2d-tile/SKILL.md#terrain-block-generation),
select the texture page using the world coordinates.
Keep this page selection after recoloring the generated sheet.

Terraria handles neighboring tiles and exposed edges.

Example: a solid volcanic rock that merges with dirt.

```csharp
using Terraria;
using Terraria.ModLoader;

namespace MyMod.Tiles;

public sealed class VolcanicRock : ModTile
{
    public override void SetStaticDefaults()
    {
        Main.tileSolid[Type] = true;
        Main.tileBlockLight[Type] = true;
        Main.tileMergeDirt[Type] = true;
    }

    public override void AnimateIndividualTile(
        int type, int i, int j,
        ref int frameXOffset,
        ref int frameYOffset)
    {
        frameXOffset = (i % 4) * 288;
        frameYOffset = (j % 4) * 270;
    }
}
```

Use `Main.tileMergeDirt` when the block should blend with dirt.
Choose other merge rules to match the requested behavior.

Keep the normal terrain framing for this layout.

Check isolated blocks, connected surfaces, corners and transitions
with neighboring materials.

### Grass on dirt

For grass on dirt, use the grass settings below. Each page is 288 × 396 pixels.

Example: [cherry blossom grass](../2d-tile/SKILL.md#grass-and-terrain-surfaces).

```csharp
using Terraria;
using Terraria.ID;
using Terraria.ModLoader;

namespace MyMod.Tiles;

public sealed class CherryGrass : ModTile
{
    public override void SetStaticDefaults()
    {
        Main.tileSolid[Type] = true;
        Main.tileBlockLight[Type] = true;
        TileID.Sets.Grass[Type] = true;
        Main.tileMerge[TileID.Dirt][Type] = true;
    }

    public override void AnimateIndividualTile(
        int type, int i, int j,
        ref int frameXOffset,
        ref int frameYOffset)
    {
        frameXOffset = (i % 4) * 288;
        frameYOffset = (j % 4) * 396;
    }
}
```

The grass settings control tile connections.
For natural spreading, implement `RandomUpdate()`.
For vegetation on this grass, see [plants](../plant/SKILL.md) and [trees](../tree/SKILL.md).
See `WorldGen.SpreadGrass()` for the vanilla behavior.

## Background walls

Example: a [generated crystal wall](../2d-tile/SKILL.md#background-walls) and its placing item.
Save the Wall PNG as `Walls/CrystalWall.png` and the Item PNG as `Walls/CrystalWallItem.png`.

```csharp
using Microsoft.Xna.Framework;
using Terraria;
using Terraria.ModLoader;

namespace MyMod.Walls;

public sealed class CrystalWall : ModWall
{
    public override void SetStaticDefaults()
    {
        Main.wallHouse[Type] = true;
        Main.wallLargeFrames[Type] = 2;
        AddMapEntry(new Color(45, 80, 130));
    }
}

public sealed class CrystalWallItem : ModItem
{
    public override void SetDefaults()
    {
        Item.DefaultToPlaceableWall(ModContent.WallType<CrystalWall>());
    }
}
```

Use the default framing for a standard Gray Brick Wall layout.
For a vanilla layout with a repeating pattern, use the matching wall setting.

Example — use the Smooth Marble Wall layout.

```csharp
public override void SetStaticDefaults()
{
    Main.wallHouse[Type] = true;
    Main.wallLargeFrames[Type] = Main.wallLargeFrames[WallID.MarbleBlock];
}
```

Use `Main.wallLargeFrames[Type] = 2` for the generated 2 × 2 repeat.
Set `Main.wallHouse[Type]` to true if the wall should count for housing.

## Modify an existing tile

Filter each `GlobalTile` hook by tile type before applying the change.
For furniture with multiple styles, read the placed style using `TileObjectData.GetTileStyle(Main.tile[i, j])` after checking that the tile is active and of the intended type.

For example, reduce the dust from a failed hit on a Stone Block.

```csharp
public sealed class StoneDust : GlobalTile
{
    public override void NumDust(int i, int j, int type, bool fail, ref int num)
    {
        if (type == TileID.Stone && fail)
            num = 1;
    }
}
```

## Handle placement, interaction and removal

- Use `CanPlace()` for placement rules. The preview can call this hook, so keep it free of world changes. Use `PlaceInWorld()` for actions after item placement.
- Use `RightClick()` for local interaction and `MouseOver()` for cursor feedback. For a shared action, route the request to the server and check the sender, range, tile type and state before changing the tile.
- Use `HitWire()` for wiring. Normalize the clicked cell to the furniture's top-left cell using its frame and object data. Skip the other cells with `Wiring.SkipWire()` when the activation affects the entire piece of furniture.
- Use `ModTileEntity` if each placed tile needs its own data. Store the entity at the furniture's top-left cell and remove it from `KillMultiTile()`. For a one-cell tile, use the successful removal path in `KillTile()`.
- Use the existing placement and destruction APIs when changing tiles in code. Check their synchronization behavior. For a custom server-side frame change, send the affected rectangle with `NetMessage.SendTileSquare()`.

Follow [multiplayer](../multiplayer/SKILL.md) for shared actions and [world state](../world/SKILL.md) for per-world data.
The tile APIs above were checked against tModLoader build `27054496` in `ModTile`, `GlobalTile`, `TileLoader` and `TileObjectData`.

## Use a custom tile in a preset world

If the player wants the new tile or furniture in a preset world,
follow [world editing](../world-edit/SKILL.md#place-furniture-and-multi-tile-objects).

For example, the workbench above uses the tile name
`MyMod/TrailWorkbench` and the placing item `MyMod/TrailWorkbenchItem`.

Use `ModTileEntity` for per-instance state. For example, save and load
an integer named `energy`.

```csharp
public int Energy;
public override void SaveData(TagCompound tag) => tag["energy"] = Energy;
public override void LoadData(TagCompound tag) => Energy = tag.GetInt("energy");
```

Set the same field in the [preset record](../world-edit/SKILL.md#mod-items-and-custom-entities).
Check each instance after reloading the world.

## Placement example

For example, attach a BenchCounter entity to each TrailWorkbench. Register the placement hook before `TileObjectData.addTile(Type)`. Remove it in `KillMultiTile`. Add the save and load methods above if the counter stores energy.

C# example.

```csharp
// In TrailWorkbench.SetStaticDefaults, after CopyFrom
TileObjectData.newTile.HookPostPlaceMyPlayer =
    ModContent.GetInstance<BenchCounter>().Generic_HookPostPlaceMyPlayer;

// In TrailWorkbench
public override void KillMultiTile(int i, int j, int frameX, int frameY)
    => ModContent.GetInstance<BenchCounter>().Kill(i, j);

// In the same namespace
public sealed class BenchCounter : ModTileEntity
{
    public override bool IsTileValidForEntity(int x, int y)
    {
        Tile tile = Main.tile[x, y];
        return tile.HasTile && tile.TileType == ModContent.TileType<TrailWorkbench>()
            && tile.TileFrameX == 0 && tile.TileFrameY == 0;
    }
}
```

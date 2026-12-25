---
name: tree
description: Add trees and saplings. Set the soil, trunk, branches, canopy, growth and drops.
---

# Trees

Use `ModTree` for a tree that grows on a specific soil. Use `ModPalmTree` for a palm.
For small mushrooms and vines, see [plants](../plant/SKILL.md).

## Find a reference

Find the soil and sapling in [tiles.tsv](../../../docs/game-data/tiles.tsv).
See [plants and trees](../2d-tile/SKILL.md#plants-and-trees) for artwork.

Example: inspect the tree hooks with `inspect_game_api`.

```json
{"action":"members","target":"Terraria.ModLoader.ModTree"}
```

Example: check how the game selects the canopy with `inspect_game_code`.

```json
{"action":"search","target":"GetCommonTreeFoliageData(","context":1,"limit":3}
```

## Register a tree

Ordinary `ModTree` trees share `TileID.Trees`. The soil selects the tree.
Two `ModTree` registrations for the same soil conflict.
For different looks on one soil, consider foliage variants.

Example: grow a crystal tree on the custom `CrystalGrass` from the [plant example](../plant/SKILL.md#place-a-plant).
Use a recolored forest trunk page, branches and canopy. Replace `MyMod` with the mod's internal name.

```csharp
using Microsoft.Xna.Framework.Graphics;
using ReLogic.Content;
using Terraria.GameContent;
using Terraria.ID;
using Terraria.ModLoader;
using MyMod.Tiles;

namespace MyMod.Trees;

public sealed class CrystalTree : ModTree
{
    public override TreePaintingSettings TreeShaderSettings { get; } = new();

    public override void SetStaticDefaults()
    {
        GrowsOnTileId = new[] { (int)ModContent.TileType<CrystalGrass>() };
    }

    public override Asset<Texture2D> GetTexture() =>
        ModContent.Request<Texture2D>("MyMod/Trees/Trunk");

    public override Asset<Texture2D> GetBranchTextures() =>
        ModContent.Request<Texture2D>("MyMod/Trees/Branches");

    public override Asset<Texture2D> GetTopTextures() =>
        ModContent.Request<Texture2D>("MyMod/Trees/Tops");

    public override int DropWood() => ItemID.Wood;
}
```

## Growth and appearance

The default sapling is `TileID.Saplings`, style 0. For a custom sapling, check `SaplingGrowthType` and `TileID.Sets.TreeSapling`.
Use `WorldGen.GrowTree` to attempt ordinary tree growth. Check the soil, nearby space, walls and liquid if it fails.

## Canopy and branch frames

Use the visible frame dimensions.
Terraria adds the 2-pixel gap between canopy frames.

| Vanilla texture | PNG size | Frame size |
|---|---|---|
| Tree_Tops_0 | 246 × 82 | 80 × 80 |
| Tree_Tops_29 | 360 × 98 | 118 × 96 |
| Tree_Tops_24 | 354 × 98 | 116 × 96 |
| Tree_Branches_0 | 84 × 126 | 40 × 40 |

For a recolored forest canopy, keep the default 80 × 80 frame.
No override is necessary.

Example: use the frame dimensions of a cherry tree canopy.

```csharp
public override void SetTreeFoliageSettings(
    int i, int j, Terraria.Tile tile,
    int xoffset, ref int treeFrame, int floorY,
    ref int topTextureFrameWidth,
    ref int topTextureFrameHeight)
{
    topTextureFrameWidth = 118;
    topTextureFrameHeight = 96;
}
```

Check all canopy variants and both branch directions.

## Wood and extra drops

Use `DropWood()` for the wood item.
Use `Shake()` for rewards from shaking a tree.

Example: drop a custom wood item.

```csharp
public override int DropWood() =>
    ModContent.ItemType<CrystalWood>();
```

Tree drop hooks run for individual tiles.
For a reward that drops once when the tree base is removed,
use `WorldGen.GetTreeBottom` to identify the main trunk.

Example: drop one or two amethysts from a crystal tree.

```csharp
using Terraria;
using Terraria.DataStructures;
using Terraria.ID;
using Terraria.ModLoader;
using MyMod.Tiles;

namespace MyMod.Trees;

public sealed class CrystalTreeDrops : GlobalTile
{
    public override void Drop(int i, int j, int type)
    {
        if (type != TileID.Trees ||
            Main.netMode == NetmodeID.MultiplayerClient)
            return;

        WorldGen.GetTreeBottom(i, j, out int x, out int y);

        if (i != x || j != y - 1)
            return;

        Tile soil = Main.tile[x, y];

        if (!soil.HasTile ||
            soil.TileType != ModContent.TileType<CrystalGrass>())
            return;

        Item.NewItem(
            new EntitySource_TileBreak(i, j),
            i * 16, j * 16, 16, 16,
            ItemID.Amethyst,
            Main.rand.Next(1, 3));
    }
}
```

Use the same main trunk position when counting trees.

## Test the change

Adapt the [tree test](../../../reference/effect-tests/tree.cs) to the request.
Check the registered soil and wood. In a test world, grow several trees and try a blocked site.
Check roots, both branches and all canopy frames in the client.
Chop trees with different root layouts.
Count the total drops from each tree.

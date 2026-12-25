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

The default canopy frame is 80 × 80 pixels. Branch frames are 40 × 40.
For a different canopy size, use `SetTreeFoliageSettings`.
Example: for a vanilla cherry tree canopy, set these values inside `SetTreeFoliageSettings`.

```csharp
topTextureFrameWidth = 118;
topTextureFrameHeight = 96;
```

Use `Shake` for shake rewards and `DropWood` for the wood item.

## Test the change

Adapt the [tree test](../../../reference/effect-tests/tree.cs) to the request.
Check the registered soil and wood. In a test world, grow several trees and try a blocked site.
Check roots, both branches and the canopy in the client. Chop a tree and check the actual drops.

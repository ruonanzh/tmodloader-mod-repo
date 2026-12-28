---
name: plant
description: Add flowers, mushrooms, crops and vines. Control placement, natural growth, harvest and wind movement.
---

# Plants

Use `ModTile` for a new plant. Use `GlobalTile` to change an existing tile.
For [grass](../tile/SKILL.md#grass-on-dirt), [trees](../tree/SKILL.md) or [biome activation](../biome/SKILL.md), follow the related skill.

## Find a reference

Check [tiles.tsv](../../../docs/game-data/tiles.tsv) for the plant and its support.
Use [existing artwork](../2d-tile/SKILL.md#plants-and-trees) or recolor it.
Check which frames are different plants and which are growth stages.

Example: inspect the random update hook with `inspect_game_api`.

```json
{"action":"members","target":"Terraria.ModLoader.ModBlockType"}
```

Example: find the vanilla growth code with `inspect_game_code`.

```json
{"action":"search","target":"UpdateWorld_GrassGrowth(","context":1,"limit":3}
```

## Place a plant

Example: a flower on a custom grass tile. Adapt the names, support and drop.
For this example, copy the [grass example](../tile/SKILL.md#grass-on-dirt) and rename `CherryGrass` to `CrystalGrass`.
Save one 16 × 20 sprite as `Tiles/CrystalBloom.png`.

```csharp
using Terraria;
using Terraria.ID;
using Terraria.ModLoader;
using Terraria.ObjectData;

namespace MyMod.Tiles;

public sealed class CrystalBloom : ModTile
{
    public override void SetStaticDefaults()
    {
        Main.tileFrameImportant[Type] = true;
        Main.tileCut[Type] = true;
        TileID.Sets.SwaysInWindBasic[Type] = true;

        TileObjectData.newTile.CopyFrom(TileObjectData.Style1x1);
        TileObjectData.newTile.CoordinateHeights = new[] { 20 };
        TileObjectData.newTile.AnchorValidTiles = new[] { (int)ModContent.TileType<CrystalGrass>() };
        TileObjectData.addTile(Type);
        RegisterItemDrop(ItemID.Amethyst);
    }
}
```

## Grow and harvest

Use [world generation](../world-generation/SKILL.md) for the initial population.
For later growth, update the support tile. Update the plant itself for later stages.

Example: add this method to `CrystalGrass`. The chance applies to each random update of the grass.

```csharp
public override void RandomUpdate(int i, int j)
{
    if (Main.netMode == NetmodeID.MultiplayerClient ||
        !WorldGen.InWorld(i, j, 2) || !WorldGen.genRand.NextBool(12))
        return;

    Tile above = Main.tile[i, j - 1];
    if (above.HasTile || above.LiquidAmount > 0)
        return;

    if (WorldGen.PlaceObject(i, j - 1, ModContent.TileType<CrystalBloom>(), mute: true)
        && Main.netMode == NetmodeID.Server)
        NetMessage.SendTileSquare(-1, i, j - 1);
}
```

For crops, store the stage in the tile style or tile type. Check the stage when the player harvests the crop.
For example, a strawberry plant can change from a sprout to flowers to fruit. Give fruit only at the last stage.
For a seed or a harvested item, see [items](../item/SKILL.md).

## Vines and wind

Grow a hanging vine down into an empty cell.
Check its anchor and length.
Inspect `WorldGen.GrowMoreVines` and `WorldGen.TileFrame` for density and conversion rules.
Use the game's wind effects with static sprites.

- Single plants use `SwaysInWindBasic`.
- Multi-tile plants use `MultiTileSway` and `MultiTileGrass`.

### Hanging vines

`IsVine` controls vine behavior.
`VineThreads` enables wind movement.
Use `Main.tileRope` if the player can climb the vine.

Example: a hanging vine that moves in the wind.

```csharp
using Microsoft.Xna.Framework.Graphics;
using Terraria;
using Terraria.ID;
using Terraria.ModLoader;

namespace MyMod.Tiles;

public sealed class CrystalVine : ModTile
{
    public override void SetStaticDefaults()
    {
        Main.tileFrameImportant[Type] = true;
        Main.tileCut[Type] = true;

        TileID.Sets.IsVine[Type] = true;
        TileID.Sets.VineThreads[Type] = true;
    }

    public override bool PreDraw(
        int i, int j, SpriteBatch spriteBatch)
    {
        Main.instance.TilesRenderer
            .CrawlToTopOfVineAndAddSpecialPoint(j, i);

        return false;
    }
}
```

The drawing method takes the vertical coordinate first.

Check that the vine keeps its type on the intended support.
Check wind movement outdoors when needed.

## Optional tests

The [plant example](../../../reference/effect-tests/plant.cs) checks registration.
For growth and harvest, adapt the [world placement test](../../../reference/effect-tests/tile/placement.cs).
Check the plant on valid and invalid soil. Remove the support and check the drop.
For crops, test harvest before and after maturity. For vines, cut a middle section.
Compare the plant and vine positions with wind from opposite directions in the game client. For shared growth, follow [multiplayer](../multiplayer/SKILL.md).

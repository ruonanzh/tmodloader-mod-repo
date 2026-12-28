---
name: biome
description: Define a biome, its activation conditions and local scene effects.
---

# Biomes

Use `ModBiome` to identify a region during play. Use [world generation](../world-generation/SKILL.md) to create terrain. For a scene change alone, check `ModSceneEffect`.

For vegetation, see [plants](../plant/SKILL.md) and [trees](../tree/SKILL.md). For enemies, see [spawn rules](../npc/SKILL.md).
Bestiary images and the in-game background have different uses.

## Scene artwork

Follow [2D art](../2d-art/SKILL.md). Reuse or recolor the nearest vanilla scene.
Check which layers the scene draws in `ModSceneEffect`.

Example: compare a background, cloud, rain, sun, moon and map background.

`find_game_asset`

```json
{"action":"preview","keys":["Images/Background_12","Images/Cloud_1","Images/Rain","Images/Sun","Images/Moon_0","Images/MapBG1"]}
```

Use `ModSurfaceBackgroundStyle` for distant, middle and close layers.
Use `ModUndergroundBackgroundStyle` for underground layers.
Keep the edges aligned when the background repeats. Check the scene while the camera moves.
Use a separate 115 × 65 image for `MapBackground`.

Example: give a cloud a violet tint.

`find_game_asset`

```json
{"action":"extract","key":"Images/Cloud_1"}
```

`process_2d_asset`

```json
{"action":"recolor","type":"image","source":"<Cloud_1_png>","mode":"gradient","gradient":["#1D123A","#7852BC","#F0DEFF"],"out":"your_mods/star/.preview/cloud_v1.png"}
```

For water, check the main texture, blocks, slopes and waterfall together.
Recolor each matching sheet with the same palette. Keep the original transparency.

`find_game_asset`

```json
{"action":"preview","keys":["Images/Misc/water_0","Images/Liquid_0","Images/LiquidSlope_0","Images/Waterfall_0"]}
```

For a new `ModWaterStyle`, the default block and slope paths end in `_Block` and `_Slope`.
Use `ModWaterfallStyle` for the waterfall. Keep the frame order and transparency.

## Inspection examples

Follow [game inspection](../game-inspector/SKILL.md) for open questions. Check the biome hooks and where the game evaluates them.

Example for `inspect_game_api`.

```json
{"action":"members","target":"Terraria.ModLoader.ModBiome"}
```

Example for `inspect_game_code`.

```json
{"action":"search","target":"IsBiomeActive(","context":1,"limit":3}
```

## Use existing zones

In a ModBiome, activate a region in the underground snow biome.

```csharp
public override bool IsBiomeActive(Player player)
{
    return player.ZoneSnow && player.ZoneDirtLayerHeight;
}
```

## Count nearby tiles

Example: activate a crystal forest near 100 or more custom grass tiles.
Adapt the tile type and threshold. This example uses the soil from [plants](../plant/SKILL.md#place-a-plant).

```csharp
using System;
using Terraria;
using Terraria.ModLoader;
using MyMod.Tiles;

namespace MyMod.Biomes;

public sealed class ForestCounts : ModSystem
{
    public int GrassCount { get; private set; }

    public override void TileCountsAvailable(ReadOnlySpan<int> tileCounts)
    {
        GrassCount = tileCounts[ModContent.TileType<CrystalGrass>()];
    }
}

public sealed class CrystalForest : ModBiome
{
    public override bool IsBiomeActive(Player player)
    {
        return ModContent.GetInstance<ForestCounts>().GrassCount >= 100;
    }
}
```

The count describes the current scan. For [multiplayer](../multiplayer/SKILL.md), check the biome of the relevant player.
Example: use `spawnInfo.Player.InModBiome<CrystalForest>()` in an NPC spawn rule.

## Optional tests

After you change the zone flags, update the biome state before you check an effect.

C# example.

```csharp
LoaderManager.Get<BiomeLoader>().UpdateBiomes(player);
bool inside = player.InModBiome(biome);
```

See the [condition example](../../../reference/effect-tests/biome.cs) or the [entry and exit example](../../../reference/effect-tests/biome/activation.cs).
Change one condition at a time. Check the requested scene or spawn change on both sides of the boundary.
Example: adapt the [threshold test](../../../reference/effect-tests/biome/threshold.cs) to check 99, 100 and 99 tiles. Verify the actual tile scan separately in a world.

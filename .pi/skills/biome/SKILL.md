---
name: biome
description: Define a biome, its activation conditions and local scene effects.
---

# Biomes

Use `ModBiome` to identify a region during play. Use [world generation](../world-generation/SKILL.md) to create terrain. For a scene change alone, check `ModSceneEffect`.

For vegetation, see [plants](../plant/SKILL.md) and [trees](../tree/SKILL.md). For enemies, see [spawn rules](../npc/SKILL.md).
Bestiary images and the in-game background have different uses.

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

## Test the change

After you change the zone flags, update the biome state before you check an effect.

C# example.

```csharp
LoaderManager.Get<BiomeLoader>().UpdateBiomes(player);
bool inside = player.InModBiome(biome);
```

Adapt the [condition example](../../../reference/effect-tests/biome.cs) or the [entry and exit example](../../../reference/effect-tests/biome/activation.cs) to the request.
Change one condition at a time. Check the requested scene or spawn change on both sides of the boundary.
Example: adapt the [threshold test](../../../reference/effect-tests/biome/threshold.cs) to check 99, 100 and 99 tiles. Verify the actual tile scan separately in a world.

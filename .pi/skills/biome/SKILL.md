---
name: biome
description: Define a biome, its activation conditions and local scene effects.
---

# Biomes

Use `ModBiome` to identify a region during play. Use [world generation](../world-generation/SKILL.md) to create terrain. For a scene change alone, check `ModSceneEffect`.

For a block threshold, count the relevant tiles in `ModSystem.TileCountsAvailable`. Check the player's biome in [spawn rules](../npc/SKILL.md). Bestiary images and the in-game background have different uses.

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

## C# example

In a ModBiome, activate a region in the underground snow biome.

```csharp
public override bool IsBiomeActive(Player player)
{
    return player.ZoneSnow && player.ZoneDirtLayerHeight;
}
```

## Test the change

After you change the zone flags, update the biome state before you check an effect.

C# example.

```csharp
LoaderManager.Get<BiomeLoader>().UpdateBiomes(player);
bool inside = player.InModBiome(biome);
```

Adapt the [condition example](../../../reference/effect-tests/biome.cs) or the [entry and exit example](../../../reference/effect-tests/biome/activation.cs) to the request.
Change one condition at a time. Check the requested scene or spawn change on both sides of the boundary.

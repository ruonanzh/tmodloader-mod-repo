---
name: world-generation
description: Add or modify tModLoader generation passes for terrain, ores, structures and Hardmode conversion. Covers pass order, seeded placement, world bounds and disposable-world tests.
---

# World generation

Use `ModSystem.ModifyWorldGenTasks()` for changes made while creating a new world.
Use `ModifyHardmodeTasks()` for the initial Hardmode conversion.
For a change that runs during regular play or when loading an existing world, follow [world state](../world/SKILL.md).

## Choose the pass

Identify the feature's required terrain, biome, structures and tile data.
Use `inspect_game_code` to locate the relevant pass in `WorldGen` and check which passes read or change the same area later.
Find anchors by their verified names because another mod or a special seed can change the pass list.
If the anchor is missing or disabled, skip the dependent change with a specific log message unless the feature has a verified alternative.

Use `PreWorldGen()` to prepare generation-only state and `PostWorldGen()` for work that needs the completed terrain.
Use `GenPass.Disable()` when the player requests disabling a vanilla pass.
Check which later passes rely on its output.
If replacing a pass, preserve the output that later passes require and account for the replacement's weight.
Hardmode passes in the checked build can receive null progress and configuration objects.

## Add a generation pass

This example adds a six-tile clay seam after the vanilla ore pass.
The callback searches for a small rectangle of dry stone and stops after one successful placement or 200 attempts.

```csharp
using System.Collections.Generic;
using Microsoft.Xna.Framework;
using Terraria;
using Terraria.GameContent.Generation;
using Terraria.ID;
using Terraria.ModLoader;
using Terraria.WorldBuilding;

namespace MyMod.Worlds;

public sealed class StoneSeams : ModSystem
{
    public override void ModifyWorldGenTasks(List<GenPass> tasks, ref double totalWeight)
    {
        int anchor = tasks.FindIndex(pass => pass.Name == "Shinies" && pass.Enabled);
        if (anchor < 0)
        {
            Mod.Logger.Warn("Skipped Clay Seam because the Shinies pass is unavailable.");
            return;
        }

        var seam = new PassLegacy("Clay Seam", (progress, _) =>
        {
            progress.Message = "Placing a clay seam";
            PlaceClaySeam();
        }, 1d);
        tasks.Insert(anchor + 1, seam);
        totalWeight += seam.Weight;
    }

    private static void PlaceClaySeam()
    {
        const int width = 3;
        const int height = 2;
        const int padding = 5;
        int top = (int)GenVars.rockLayer + padding;
        int bottom = Main.UnderworldLayer - height - padding;
        if (top >= bottom || Main.maxTilesX <= 2 * padding + width)
            return;

        for (int attempt = 0; attempt < 200; attempt++)
        {
            var area = new Rectangle(
                WorldGen.genRand.Next(padding, Main.maxTilesX - width - padding),
                WorldGen.genRand.Next(top, bottom), width, height);
            if (!GenVars.structures.CanPlace(area, padding) || !IsDryStone(area))
                continue;

            for (int x = area.Left; x < area.Right; x++)
            {
                for (int y = area.Top; y < area.Bottom; y++)
                    Main.tile[x, y].TileType = TileID.ClayBlock;
            }
            GenVars.structures.AddProtectedStructure(area, padding);
            return;
        }
    }

    private static bool IsDryStone(Rectangle area)
    {
        for (int x = area.Left; x < area.Right; x++)
        {
            for (int y = area.Top; y < area.Bottom; y++)
            {
                Tile tile = Main.tile[x, y];
                if (!tile.HasTile || tile.TileType != TileID.Stone || tile.LiquidAmount != 0)
                    return false;
            }
        }

        return true;
    }
}
```

Use `WorldGen.genRand` for seeded choices.
Check bounds for the entire footprint and any padding before accessing tiles.
Use `GenVars.structures` to check for protected features and register finished structures. Also check that the actual tiles and liquids match the feature's needs.
For an ore vein, check `WorldGen.TileRunner()` and its overwrite behavior before substituting it for a bounded tile conversion.
Use `WorldGen.PlaceObject()` for frame-important objects and check the result. Verify support, correct style, contents and the expected footprint before reserving the placement.

Generate terrain during creation on the machine making the world. In multiplayer, let the server run the initial Hardmode tasks and send the resulting world sections.
The generation hooks and `Shinies` anchor were checked against tModLoader build `27054496` in `WorldGen`, `GenPass` and `SystemLoader`.

## Test generation

Run `validate_mod` and follow [mod-creator](../mod-creator/SKILL.md) for testing and delivery.
Adapt the [world generation effect test](../../../reference/effect-tests/world-generation.cs) to check pass placement, weight and the behavior when its anchor is unavailable.
That test calls the pass-list hook before a world opens.

Generate a fresh isolated world with the target mod and inspect the expected placement, tile counts and nearby terrain after all passes finish.
Record the seed and placement coordinates or log the reason a pass skipped its feature.
Repeat with the same seed and mod set to verify the result. Try another seed and the affected world sizes or seed variants to check bounds and failed placement paths.
For a Hardmode change, trigger the conversion in an isolated existing world and check that the change survives save and reload.
The [headless world runner](../../../tools/headless-test/README.md) exercises loader startup and the probe's own save and reload. Use `world --control` to compare generated worlds with the same seed. Read the world snapshots and check the requested changes and unaffected areas.

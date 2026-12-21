---
name: world-generation
description: Inspect a tile selection sent from the tModLoader World Editor. Also use to generate and compare world candidates, keep the player's chosen world, or change generation rules in a mod.
---

# World generation

## Inspect a selection in the World Editor

If the player's message includes a world manifest and a tile rectangle from the World Editor, open that manifest in the bound project. Resolve `working.wld` relative to the manifest directory. Use the zero-based rectangle to inspect the current working save with the [read-only JavaScript reader](../../../tools/world/README.md#inspect-a-selection).

For a question about one chest, look for its saved coordinates in the selection and report its vanilla contents. If multiple chests match, give their coordinates so the player can identify the intended chest. If none match, report the rectangle checked and ask the player to include the entire chest.

Keep both save pairs intact. Do not generate another world or claim that a world edit was applied through this inspection. If the player asks for a change, explain what it would affect in the inspected area. State that the change has not been applied. If a requested detail depends on modded tiles or items in `.twld`, check a matching runtime capture or report that detail as unverified.

## Generate or compare worlds

Use this route when the player wants a new world, a seed search, or a choice of terrain. For advice alone, answer from evidence without creating a project.

For a generation request, translate the player's priorities into world settings and visible checks. A request for easy building near spawn can be checked against local slopes, open area and nearby water. Keep requested size, difficulty, evil and seed. Use defaults for unspecified settings. Search across random seeds when the player describes terrain without a seed.

Follow [setup-workspace](../setup-workspace/SKILL.md) for tModLoader. Use the bound project. If none is bound, call `create_mod_folder` before writing files.
Use the [world generation commands](../../../tools/world/README.md) to generate disposable candidates in `.preview/`. A standard generation request can use an empty project directory. Use `--mod` only when the player wants an existing confirmed mod's generation rules. Validate that package first.

Compare the real maps and the matching survey or snapshot. Use the spawn preview for nearby details when available. Ground each comparison in observed facts such as distance from spawn or width of a dry surface. Treat survey biome ranges as estimates. Tell the player if the available evidence does not establish a requested feature.

If the survey, snapshot and PNGs lack a measurement, adapt a [tile query example](../../../tools/world/README.md#measure-a-custom-condition).
Use `loadWorld` for read-only tile queries. Keep any custom analysis script in the bound project's `.preview/`.
Define the condition from the player's request. Check the same condition across candidates and return concise coordinates and measurements.
The reader covers vanilla `.wld` data. If the check depends on modded tiles or items in `.twld`, use a matching runtime capture or report the condition as unverified.

Use [Mod Page](../mod-page/SKILL.md) for the comparison. Embed each actual map as a PNG data URL. Add the spawn preview when it helps the player decide. Label options in the player's language. Keep the seed and candidate ID with each named radio choice. Summarize the relevant differences and leave space for comments. Present close matches with their tradeoffs if no candidate meets every preference.

Wait for the player to confirm which candidate to keep. Treat saved page values as feedback. Use `--select` with the confirmed ID. Open the reported manifest and verify that both save pairs are present.
Link `world/project.world.json` using its actual workspace-relative path and translate the label **Open in World Editor**. The player can pan, zoom, fit the map, center on spawn, inspect tile coordinates and send the agent a question about a selected area.
The World Editor shows a cached map of the working `.wld`. Modded data in the `.twld` sidecar is outside the map's coverage.
If the player asks to open a previously selected world without a map cache, follow [prepare the map](../../../tools/world/README.md#view-the-selected-world).
Report selection as a workspace handoff. Game installation is a separate task.

If the player changes the terrain preferences, generate additional candidates and revise the same comparison page. If generation fails, read the error and use the completed evidence you have. If selection reports an existing world directory, keep it and report the conflict.

## Change the generation rules in a mod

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

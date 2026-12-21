# Test tModLoader mods without a window

Run these commands from the repository root using Node.js from Pi Desktop. The test runner uses the .NET runtime included with tModLoader. First run `validate_mod` on the project. Use the same tModLoader installation for both steps. Run only trusted code. Separate save and loader directories isolate test data, but a mod can still access local files.

```sh
node tools/headless-test/run.ts your_mods/clay_recipe recipe 7
node tools/headless-test/run.ts your_mods/clay_recipe world
```

The first command loads a baseline, then loads the project with LabObserver. It checks the recipe owner, uniqueness, ingredients, quantities, recipe groups, crafting stations and conditions. The example requires seven Dirt Blocks for one Clay Block. If you change the cost to eight, validate again and replace `7` with `8`. The example assumes no external dependencies.

The second command creates a small world with LabTick. It checks the update counter before, during and after a simulated connection. No player character joins. After saving and exiting, the runner copies the world and mod data into a new directory. A fresh process reads the checkpoint to verify that the probe saved its own data.

The runner prints the temporary directory for each run. Check `status.json` for launch arguments, process IDs and exit status. Check `packages.json` for loaded packages and hashes. Read the observations in `save/observed.json` or `save/result*.json`. The runner preserves failed runs. Remove the directory only after the process exits. Validate again if the source, version or hash changes. The runner leaves the mod and probes out of the player installation.

## Inspect generated worlds

Use `world` to inspect the new test world and its saved copy. Add `--control` to generate another world with the same seed without the target mod.

```sh
node tools/headless-test/run.ts your_mods/clay_recipe world --control
```

Open the `worlds.json` path printed after the run. The observer reads the isolated world on the first observation, before the runner starts simulated play. It never opens a player world. The runner saves only its disposable copies.

- `target` and `artifactHash` identify the validated package.
- `snapshots.control` is the optional baseline. `fresh` is a separate generation with the target enabled. `cold` reloads the saved **fresh** world with the target still enabled.
- Each snapshot includes the seed, width, height, game mode, spawn coordinates and layer boundaries in tiles. Y increases downward. `flags` includes Hardmode, world evil and selected boss defeats.
- `tiles` counts occupied foreground cells by tile key, including actuated cells. Equal counts do not establish equal positions.
- `chests` lists top-left coordinates, tile type, key, style, frame, depth relative to the surface, capacity, free slots and occupied items. Each item records its zero-based slot, type, key, stack and prefix. Other mod-specific item data is outside this report.
- `differences.generation` compares control to fresh when requested. `differences.reload` compares fresh to cold. Tile counts are signed deltas. Changed flags show both values. Chests match by coordinates. For changed chests, read the listed slots in both snapshots. Metadata-only changes have an empty slot list.

For example, to inspect underground gold chests, filter `chests` by `type === 21 && style === 1 && belowSurface`. Compare each original slot and new stack. Check full chests and unaffected styles separately.

A successful run confirms that the observer completed. Verify the expected values yourself. World updates or a mod's random choices can also produce differences. Check custom persistence and exact terrain placement separately.

## Check other recipes

List every expected recipe in registration order in `.preview/recipes.json` inside the bound project. Use the internal mod name and item IDs from the current tModLoader build. This example matches the sample project.

```json
[{"owner":"EarthToClay","active":true,"product":133,"quantity":1,"ingredients":[{"type":2,"count":7}],"tiles":[],"conditions":0,"groups":[]}]
```

Run `node tools/headless-test/run.ts your_mods/clay_recipe recipes`. The probe compares the owner, output, ingredients, crafting stations, condition count and recipe groups. An empty list fails. Registration alone cannot verify ingredient consumption.

## Test gameplay effects

Copy a relevant example into the project's `.preview/tests/` directory. Adapt the internal names, setup and expected values to the request. Add checks for any conditions or interactions the example omits. Keep the test code out of `src/`.

| Example | What it checks |
|---|---|
| [Accessory](examples/item/accessory.cs) | Four damage modifiers, defense and reset |
| [Consumable](examples/item/consumable.cs) | Stack count, buff duration and movement speed |
| [Weapon](examples/item/weapon.cs) | Base damage, damage class and the hit callback |
| [Player buff](examples/buff/player-buff.cs) | Defense, reapplication and removal with an optional baseline |
| [NPC debuff](examples/buff/npc-debuff.cs) | Poison refresh and immunity |
| [Craft](examples/recipe/craft.cs) | Material consumption, output, insufficient materials and a missing station |
| [Tooltip](examples/localization/tooltip.cs) | Resolved item and buff text when switching languages |

Use one public class per file in the `LabEffect` namespace. Implement `IEffectTest.Run(Mod? target)` with a public instance method that returns `object`. Name the class after the file without hyphens and add `Test`. For example, `npc-debuff.cs` uses `NpcDebuffTest`. Return a non-null JSON-serializable observation. Throw an exception when an expectation fails.

Run all tests, select a single file, or add a control phase for a change to existing behavior.

```sh
node tools/headless-test/run.ts your_mods/power_ring effect
node tools/headless-test/run.ts your_mods/power_ring effect accessory.cs
node tools/headless-test/run.ts your_mods/ironskin effect player-buff.cs --control
```

The runner builds the selected files together once. Each file runs in a fresh tModLoader process. With `--control`, each file runs first without the target mod (`target == null`), then with it. Use the control option only for scripts that handle both cases. The target must load without additional mod dependencies.

The test runs in `PostSetupRecipes` on a dedicated server before a world opens. Direct callback checks do not exercise player input, world ticks, rendering or network synchronization. Use `world` for the separate save and reload check.

Read `results.json` in the printed directory for each file and phase. A failed assertion returns a nonzero exit status. If test compilation fails, check the compiler diagnostics for the test file. Staged filenames have a `Test_` prefix. Changes confined to test scripts do not require rebuilding the target.

## Run regression tests

Run `node scripts/acceptance/tml.mjs <loader-directory> <existing-test-directory>` to copy the example, check registration, remove and restore it, then reopen the world in a fresh process. Run `node --test scripts/headless-runner.test.mjs` for offline checks.

## Credits

LabTick uses [HeadlessLink.cs](https://github.com/csyyywy/terraria-dev-skills/blob/59c857c24845d6f3f01a265df5d230a0d7a5bd00/terraria-headless-test/resources/bridge/HeadlessLink.cs) under the [MIT license](LabTick/HeadlessLink.LICENSE). This project developed the other probes and runners independently.

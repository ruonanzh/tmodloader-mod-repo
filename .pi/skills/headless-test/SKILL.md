---
name: headless-test
description: Write and run tModLoader headless tests only when the player explicitly requests or approves them.
---

# Test a tModLoader mod

> **WARNING** — Only write or run headless tests if the player explicitly requests or approves them.
> Approval of the mod design does not authorize headless tests.
> Without approval, return to [mod-creator](../mod-creator/SKILL.md) for validation and delivery.

## Choose the check

Test the approved behavior. Run `validate_mod` first.
Use disposable data. Never copy player saves.

- Use `IEffectTest` for registration, values and direct hook calls before a world opens.
- Use `IWorldTest` when the check needs a loaded world. The runner repeats the check after reload.

The dedicated server has no connected player. It can deactivate a player you put in `Main.player`.
Check the test setup before you attribute a failure to the mod.
Calling `AI()` directly does not run the full NPC update.
Client checks below describe what remains unverified. Do not launch a game client as part of a headless test.

## Run a test

Adapt a [reference script](../../../reference/effect-tests/) or write your own.
Use the project's internal names and the player's expected results.
Save the script in `your_mods/<project>/.preview/tests/`, outside `src/`.
In the `LabEffect` namespace, match the class to the filename.
For example, `armor-set.cs` uses `ArmorSetTest`.

Run from the workspace root. Start with the relevant script.

```sh
node tools/headless-test/run.ts your_mods/<project> effect <test>.cs
```

Example: compare terrain with and without the mod using the same seed.

```sh
node tools/headless-test/run.ts your_mods/<project> effect terrain.cs --control
```

Example: run all scripts in the project.

```sh
node tools/headless-test/run.ts your_mods/<project> effect
```

Read `results.json` in the printed directory. For world tests, also check `worlds.json`.
If a test fails, check the mod, the test and the test environment.
Fix the cause and repeat the affected tests. Run `validate_mod` again if the mod changed.
Report the observations and any limits. See the [runner](../../../tools/headless-test/README.md) for details.

## Adapt the examples

Use the examples that match the request. They are not a checklist.

### Items and equipment

See the [test example](../../../reference/effect-tests/item/armor-set.cs). Check the full set, a missing piece and a different piece.

See the examples for [accessories](../../../reference/effect-tests/item/accessory.cs),
[consumables](../../../reference/effect-tests/item/consumable.cs)
and [weapons](../../../reference/effect-tests/item/weapon.cs).

For equipment, compare the player's stats before equipping, while equipped and after removal.
For consumables, check the quantity consumed, the effect and its duration.
For weapons, check damage, attack behavior and resource consumption.
For placeable items, check placement, interaction and removal.

For a sword with 45 base damage that sets enemies on fire for five seconds, change the weapon checks.

```csharp
if (sword.damage != 45) throw new Exception("Expected 45 base damage.");
ItemLoader.OnHitNPC(sword, new Player(), npc, default, 10);
int index = npc.FindBuffIndex(BuffID.OnFire);
if (index < 0 || npc.buffTime[index] != 300)
    throw new Exception("Expected five seconds of fire.");
```

### Recipes

The [registration example](../../../reference/effect-tests/recipe/registration.cs)
checks the registered recipe.

The [crafting example](../../../reference/effect-tests/recipe/craft.cs)
checks ingredient consumption, crafting conditions and output.

For a new recipe, check the output, ingredients, quantities, crafting stations and conditions.

For a modified or disabled recipe, check the affected crafting method and an unchanged alternative.

When testing actual crafting, check that the player receives the expected output and consumes the correct materials.
Try again with one ingredient missing or outside the required crafting station's range.

Report recipe registration and actual crafting separately.

For a cost of eight Fallen Stars, change the checks in `TryCraft`.

```csharp
const int cost = 8;
bool expected = atStation && count >= cost;
// After crafting, check the remaining stars.
if (left != count - (expected ? cost : 0))
    throw new Exception("Unexpected material consumption.");
```

Test both sides of the boundary and the missing station.

```csharp
return new[] { TryCraft(7, true), TryCraft(8, true), TryCraft(8, false) };
```

### Buffs

See the [player buff](../../../reference/effect-tests/buff/player-buff.cs) and [NPC debuff](../../../reference/effect-tests/buff/npc-debuff.cs) examples.

Compare the affected stats before applying the buff, while it is active and after it expires.

Check the duration and what happens when the same buff is applied again.

For an NPC debuff, test an affected enemy and an unaffected enemy.
For a modified vanilla buff, check that unrelated buffs retain their original behavior.

For an Ironskin change to 12 defense, keep the original value in the control run.

```csharp
int expected = target == null ? 8 : 12;
if (added != expected) throw new Exception($"Expected +{expected} defense.");
```

### Players

See the [test example](../../../reference/effect-tests/player/state.cs). Set the condition before the update. Repeat the update and then remove the condition.

The [player example](../../../reference/effect-tests/player.cs)
checks equipment bonuses, removal and re-equipping.

The example uses two synthetic players. For persistent effects, reload a disposable character. Shared effects need a separate multiplayer check.

For a charm that adds six defense, compare the same player before and after equipping it.

```csharp
if (equipped - before != 6) throw new Exception("Expected +6 defense.");
```

### NPCs

See the [test example](../../../reference/effect-tests/npc/conditional-loot.cs). Check eligibility and the registered chance separately. A single kill cannot establish the drop rate.

The [NPC example](../../../reference/effect-tests/npc.cs)
checks NPC defaults, spawn conditions and registered drop rules.

```sh
node tools/headless-test/run.ts your_mods/cave_walker effect npc.cs
```

Use a disposable world when the behavior depends on terrain
or natural spawning.

For an enemy with 120 life in Classic mode, change the life check after initialization.

```csharp
if (npc.lifeMax != 120) throw new Exception("Expected 120 life.");
```

### Bosses

See the [test example](../../../reference/effect-tests/boss/phase.cs). Check both sides of the health threshold and the first attack tick.

The [boss example](../../../reference/effect-tests/boss.cs)
checks registration, phase transitions, speed, multiplayer
authority and retreat behavior.

```sh
node tools/headless-test/run.ts your_mods/gale_eye effect boss.cs
```

For a health threshold, compare the behavior immediately
above and at the threshold.

For persistent progression, check the saved state after reload.

For phase two at one third of 900 life, test 301 life first. Then check the transition at 300.

```csharp
Main.netMode = NetmodeID.Server;
npc.life = 300;
galeEye.AI();
if (npc.ai[0] != 1f) throw new Exception("Expected phase two.");
```

### Town NPCs

See the [test example](../../../reference/effect-tests/town-npc/shop.cs). Fill the same shop before and after the unlock.

The [town NPC example](../../../reference/effect-tests/town-npc.cs)
checks NPC defaults, housing head registration, move-in conditions,
shop buttons and day and night stock.

```sh
node tools/headless-test/run.ts your_mods/cave_supplier effect town-npc.cs
```

Use a disposable world to verify actual housing or arrival.
Dialogue and purchases need a client check.

For a merchant who sells arrows only by day, compare both shop inventories.

```csharp
bool HasArrows(List<Item> items) => items.Any(i => i?.type == ItemID.WoodenArrow);
if (!HasArrows(day) || HasArrows(night))
    throw new Exception("Expected arrows only by day.");
```

### Projectiles

See the [test example](../../../reference/effect-tests/projectile/homing.cs). Change the range or turn rate. Include a target the projectile must ignore.

The [projectile example](../../../reference/effect-tests/projectile.cs)
checks the firing item's projectile type, defaults and AI results.

Direct hooks do not confirm movement, terrain collision or synchronized shots.

For a bolt that can hit three targets, check its initial penetration count.

```csharp
if (bolt.penetrate != 3) throw new Exception("Expected three hits.");
```

### Summons

See the [example](../../../reference/effect-tests/summon.cs). Change the expected slot cost. Summoning and dismissing companions through player input need a client check.

### Mounts

The [mount example](../../../reference/effect-tests/mount.cs)
shows how to check movement in both directions and a stationary jump.

Mounting, landing and dismounting need a client check.

### Tiles and furniture

For an optional placement check, adapt the [example test](../../../reference/effect-tests/tile/placement.cs)
to the requested furniture.

Use the placing item's tile type and style.
Check the resulting frames against the sprite sheet.

For random variants, check that each variant has
a matching texture region.

If the furniture uses a tile entity, check its
state after reload.

For timed behavior, advance the updates through
the expected interval.

The [tile effect test](../../../reference/effect-tests/tile.cs) checks registration, the placing item, footprint, adjacency and the style's drop mapping.
The effect test runs before a world opens.

Use an isolated world to test valid and invalid anchors, adjacent placements, interaction and breaking each part of the furniture with the expected drop count.
Save and reopen the world if the tile stores data or uses alternate styles.
Shared interactions need a separate multiplayer check.
Report which checks used a loaded world or a client.

For a three-by-two workbench, check the registered footprint.

```csharp
if (placement == null || placement.Width != 3 || placement.Height != 2)
    throw new Exception("Expected a 3 by 2 workbench.");
```

### Plants

The [plant example](../../../reference/effect-tests/plant.cs) checks registration.
For growth and harvest, adapt the [world placement test](../../../reference/effect-tests/tile/placement.cs).
Check the plant on valid and invalid soil. Remove the support and check the drop.
For crops, test harvest before and after maturity. For vines, cut a middle section.
Wind animation needs a client check. For shared growth, follow [multiplayer](../multiplayer/SKILL.md).

### Trees

See the [tree example](../../../reference/effect-tests/tree.cs).
Check the registered soil and wood. In a test world, grow several trees and try a blocked site.
Root, branch and canopy sprites need a client check.
Chop trees with different root layouts.
Count the total drops from each tree.

### Biomes

After you change the zone flags, update the biome state before you check an effect.

C# example.

```csharp
LoaderManager.Get<BiomeLoader>().UpdateBiomes(player);
bool inside = player.InModBiome(biome);
```

See the [condition example](../../../reference/effect-tests/biome.cs) or the [entry and exit example](../../../reference/effect-tests/biome/activation.cs).
Change one condition at a time. Check the requested scene or spawn change on both sides of the boundary.
Example: adapt the [threshold test](../../../reference/effect-tests/biome/threshold.cs) to check 99, 100 and 99 tiles. Verify the actual tile scan separately in a world.

### World state

See the [test example](../../../reference/effect-tests/world/event.cs). Check the start, an active update and the end. Test natural spawning separately.

The [world effect test](../../../reference/effect-tests/world/state.cs) checks the trigger, limits, lifecycle reset, save data and network payload.
The test calls hooks before a world opens and passes data through an in-memory tag and stream.

In an isolated world, trigger the event and check the desired effect, an unmet condition and the end or reset behavior.
Save and reopen that world to check the mod's data. Open another world without the milestone to check that its progress starts at the expected default.
Compare the fresh and reloaded world snapshots. Check custom mod state separately.
The [persistence test](../../../reference/effect-tests/world/persistence.cs) triggers a change and checks the mod's state after reload.
Synchronization and late joins need a separate multiplayer check.
Report which checks used a loaded world or connected clients.

For a milestone that unlocks Hardmode, check the flag after reopening the test world.

```csharp
if (reloaded && !Main.hardMode)
    throw new Exception("Hardmode did not persist.");
```

### World generation

The [world generation effect test](../../../reference/effect-tests/world/generation.cs) checks pass placement, weight and the behavior when its anchor is unavailable.
That test calls the pass-list hook before a world opens.

To verify generated terrain, create a fresh isolated world
with the target mod. Inspect the placement, tile counts
and nearby terrain.

Use the same seed for comparisons.
Try other seeds or world sizes when the result may vary.
For a Hardmode change, trigger the conversion in an isolated existing world and check that the change survives save and reload.
The [terrain test](../../../reference/effect-tests/world/terrain.cs) uses a loaded world.
Use `effect terrain.cs --control` to compare the same seed with and without the mod.
Check the requested changes and unaffected areas in the snapshots.

For a platform 61 tiles wide, count stone tiles across the requested span and expect 61.

```csharp
for (int x = Main.spawnTileX - 30; x <= Main.spawnTileX + 30; x++)
    if (Main.tile[x, y].HasTile && Main.tile[x, y].TileType == TileID.Stone)
        stones++;
```

### Fishing

See the [example](../../../reference/effect-tests/fishing.cs). Change the catch and the liquid. Check a normal catch and an enemy encounter. The visible reward needs a client check.

### Prefixes

See the [example](../../../reference/effect-tests/prefix.cs). Check an eligible item and an excluded item. Verify the stat after reforging. A single random roll cannot prove eligibility.

### Configuration

See the [example](../../../reference/effect-tests/config.cs). Check the scope and default. Change the setting twice and check the effect. Reopen the settings to check persistence.

### Localization

The [tooltip example](../../../reference/effect-tests/localization/tooltip.cs) checks resolved names and descriptions when switching languages.

Check that the game resolves the expected names and descriptions in each supported language.

For a custom key, inspect the resolved text.

```csharp
string text = Language.GetTextValue(
    "Mods.MyMod.Messages.CrystalActivated"
);
```

If the game displays a localization key or an unexpected default name, check:

- The language filename.
- The internal mod name and content name.
- The HJSON nesting and filename prefix.
- The exact key used in C#.

A successful build alone does not verify the displayed translations.

For a renamed item, check the resolved English name after switching to English.

```csharp
if (item.DisplayName.Value != "Moon Elixir")
    throw new Exception("Unexpected English item name.");
```

### UI

The [UI example](../../../reference/effect-tests/ui.cs)
checks server behavior and localized text for a client interface.

Keybinds, layout and mouse input need a client check.

For a percentage readout, check the localized text for 25 out of 100 mana.

```csharp
if (current != "Mana: 25%") throw new Exception("Expected 25 percent.");
```

### Loot and audio

For a [crate](../../../reference/effect-tests/loot.cs), adapt the reward and chance.
For an [item sound](../../../reference/effect-tests/audio.cs), check the assigned sound. Playback needs a client.

### Visual effects

See the [example](../../../reference/effect-tests/visual-effects.cs). Change the frame duration and check the last frame. The script checks timing. Visible effects need a client check.

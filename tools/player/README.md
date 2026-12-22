# Create and edit tModLoader player presets

Run these commands from the workspace root with the Node.js runtime used by Pi Desktop. Use an existing bound project under `your_mods/` and configure tModLoader using [setup-workspace](../../.pi/skills/setup-workspace/SKILL.md).

```sh
node tools/player/examples/create-player.mjs your_mods/my_project "Starter"
node tools/player/examples/edit-player.mjs "MANIFEST_PATH" "Trailblazer"
```

Use the `manifestPath` printed by the first command for `MANIFEST_PATH`. The `.plr` and `.tplr` files form the playable save pair. The output gives their paths and the verified player summary. The loader runs in an isolated save directory and the API writes the preset to the bound project.

## Script API

| Function | Purpose |
| --- | --- |
| `await create(fields, { projectDir, id, tmlDir, mod, signal })` | Prepare a preset in an existing project. Pass a display name in `fields.name`. Omit `id` to let the API assign one. |
| `await open(manifestPath, { tmlDir, mod, signal })` | Open the saved preset definition as editable fields using the manifest alone. |
| `await save(player, { lang })` | Write and verify the preset through tModLoader. Returns `manifestPath`, `plrPath`, `tplrPath`, `summary`, `pagePath` on preview success, and `warnings`. The optional preview language is `en` (default) or `zh`. |

The configured loader supplies the default `tmlDir`. Pass `mod: true` to use the bound project's verified package. Run `validate_mod` after changing the mod sources or loader. Opening a saved preset uses its recorded mod mode by default.

You can edit and save the same draft again. Saving regenerates missing `.plr` and `.tplr` outputs and rejects the save if an existing output has changed externally. The native player helper uses the common tModLoader runner timeout.

| Field | Example |
| --- | --- |
| Stats | `life: 120, maxLife: 140, mana: 25, maxMana: 40` |
| Appearance | `hair: 3, skinVariant: 2, hairColor: "#1E3C5A"`. Use `#RRGGBB` for `hairColor`, `skinColor`, `eyeColor`, `shirtColor`, `underShirtColor`, `pantsColor` and `shoeColor`. |
| Inventory | `inventory: [{ slot: 0, id: 3507, stack: 1, prefix: 0 }]` |
| Equipment and vanity | `armor: [{ slot: 0, id: 88, stack: 1, prefix: 0 }, { slot: 10, id: 89, stack: 1, prefix: 0 }]` |
| Dyes and miscellaneous equipment | Use the same item format in `dye`, `miscEquips` and `miscDyes`. |
| Storage | Use the same item format in `bank` (Piggy Bank), `bank2` (Safe), `bank3` (Defender's Forge) and `bank4` (Void Vault). Use `favorited: true` in `inventory` or `bank4`. |
| Angler quests and permanent upgrades | `anglerQuestsFinished: 12, upgrades: { usedArcaneCrystal: true }`. |
| Journey research | `difficulty: 3, research: [{ id: 8, count: 100 }]`. For a custom item, use `mod` and `name` in place of `id`. |
| Buffs | `buffs: [{ id: 2, time: 900 }]`, with time in game ticks. |

Maximum life advances in increments of 20 from 100 to 400, then in increments of 5 up to 500. Maximum mana advances in increments of 20 from 20 to 200. Current life must be at least 1 and current mana can be 0. Each must be within its chosen maximum.

Supported upgrade keys are `extraAccessory`, `unlockedBiomeTorches`, `ateArtisanBread`, `usedAegisCrystal`, `usedAegisFruit`, `usedArcaneCrystal`, `usedGalaxyPearl`, `usedGummyWorm`, `usedAmbrosia` and `unlockedSuperCart`. Values are booleans.

Use zero-based slots and numeric IDs for vanilla content. The item stack must fit the item's stack limit. Use vanilla prefix IDs accepted by the item. Only buffs that tModLoader can save are accepted, and empty buff slots are packed on reload. Use the mod's internal name and the content's internal name for custom items and buffs. The live test fixture provides the content used in this example. Substitute the internal names of your project's mod and content when adapting the script.

```js
const player = await create({
  name: "Modded Starter",
  inventory: [
    { slot: 5, mod: "LabPlayerFixture", name: "FixtureItem", stack: 3, prefix: 0 },
  ],
  buffs: [{ mod: "LabPlayerFixture", name: "FixtureBuff", time: 550 }],
  modData: [{
    mod: "LabPlayerFixture",
    name: "FixturePlayer",
    data: { nested: { level: 7, label: "fixture" } },
  }],
}, { projectDir, mod: true });
await save(player);
```

Item arrays may specify only the slots the preset needs. Custom item and buff names must resolve in the loaded package. For `modData`, use the keys and value types expected by the target `ModPlayer` and that it writes back through `SaveData`. The data accepts nested objects, strings, booleans and numbers.

## Open a player preview

Saving also attempts to write `.preview/player-<id>.modpage.html` in the project. Open `pagePath` in Pi Desktop to view the saved character, equipment, inventory, buffs and other player data. If preview generation fails, `warnings` reports the error and the verified save pair can still be used.

If the file changes while the preview is open, a notice appears. Click **Reload** to see the updated page. Reloading discards unsent edits.

Run the preview command from the workspace root to regenerate the page or change its language. The command prints a Markdown link to the page.

```sh
node tools/player/render.mjs --player "MANIFEST_PATH" --lang zh
```

Use `en` for English or `zh` for Simplified Chinese. Preview generation uses the last verified summary in the manifest and runs without launching tModLoader. It works even when the save pair is missing. The page shows player data and includes images when it can load the assets from the configured Terraria installation. Open and save older presets once to record a verified summary for previewing.

## Render a player portrait

Pass the `summary` returned by `save(player)` and the installed Terraria `Content` directory. Use the directory that contains `Images`. On macOS this is `Terraria.app/Contents/Resources/Content`. On Windows it is `Content` in the Terraria installation. Run with the Pi Desktop Node.js runtime and its `PI_DESKTOP_DOTNET` environment variable for texture decoding.

```js
import { writeFile } from "node:fs/promises";
import { save } from "./tools/player/edit.mjs";
import { portrait } from "./tools/player/portrait.mjs";

const { summary } = await save(player);
const { base, equipped, warnings } = await portrait(summary, { contentDir });
if (base) await writeFile("base.png", base);
if (equipped) await writeFile("equipped.png", equipped);
for (const warning of warnings) console.warn(warning);
```

Each available portrait is a PNG buffer on a transparent 59 by 66 pixel canvas at the original sprite scale. The canvas adds eight pixels above the native character panel for tall headgear. The base portrait shows the character's appearance. The equipped portrait adds supported vanilla helmets, chest pieces and leg armor. Vanity takes precedence in each slot. Equipment-specific glow masks and extra layers such as long coat overlays are outside the renderer's coverage. Either result can be `undefined` when the art it needs is unavailable. Warnings report texture issues and unsupported equipment.

## Run the live regression test

Use a disposable copy of tModLoader and a sibling copy of Terraria. Set `TERRA_TEST_PLAYER_GAME_DIR` if Terraria is elsewhere. Run from the Pi Desktop toolchain environment with `PI_DESKTOP_DOTNET` and `PI_DESKTOP_CSC` set to the bundled .NET launcher and Roslyn compiler.

```sh
TERRA_TEST_PLAYER_TML_DIR="/path/to/tModLoader" node --test scripts/test-player-live.mjs
```

The test creates a temporary project, builds its custom item and buff fixture, and checks the saves through tModLoader. It also verifies previews with and without Terraria assets and regenerates the save pair after deletion.

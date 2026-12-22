---
name: mod-creator
description: "Always read this skill for every task in the tModLoader workspace, including answering questions, investigating game mechanics, creating mods and modifying existing mods. Follow setup-workspace before starting any work."
---

# Make a mod

## Before starting any task

1. Follow [setup-workspace](../setup-workspace/SKILL.md) before starting any work, including answering questions and investigating game mechanics. Reuse successful checks only as allowed by setup-workspace.
2. Read [how-to-speak](../how-to-speak/SKILL.md) before your first reply to the player. Follow it throughout the session.
3. Read the [documentation index](../../../docs/INDEX.md) and consult all skills relevant to the player's request.

Apply these steps to every task, including research-only questions.

## Start with the request

| Task | Skill |
|---|---|
| Generate a world, search seeds or compare candidates | [World generation](../world-generation/SKILL.md#generate-or-compare-worlds) |
| View or analyze an existing world, build, or work with a World Editor selection | [World editing](../world-edit/SKILL.md) |
| Create or edit a character, change its starting equipment, inventory, appearance or buffs, or respond to Player Mod Page feedback | [Player presets](../player-preset/SKILL.md) |

When a world or character request is clear and requires no mod code,
use the relevant skill directly. Skip unrelated game mechanics and
source lookups.

Follow that skill's Mod Page, player confirmation and delivery steps.
After completing the requested changes, run `validate_mod` to package the project's mod code, player presets and selected worlds together.

Continue here for gameplay mods and changes to the game's generation rules.

Before proposing a lower stack limit, read the [save precautions](../../../docs/tml.md#lowering-a-stack-limit).
Warn the player about first-load loss and include backups and advance splitting in the proposal.

Use existing game art by default.
For new content such as items, NPCs, bosses, projectiles and tiles,
consider recoloring a suitable vanilla texture with `process_2d_asset`
so the player can distinguish it from the original during playtesting.

Keep the original appearance when changing existing gameplay
unless the player requests a visual change.

Use AI image generation only when the player explicitly requests it.
Keep game assets out of distributed examples.

For texture specifications, recoloring, new artwork or frame checks, follow [Terraria pixel art](../2d-art/SKILL.md).
For new or changed items, follow [Item art](../2d-item/SKILL.md) even when you reuse game art.

1. Open the documentation entry matching the request. Prefer game code, original resources, and current behavior when they differ from the guide.
2. For a research-only question, use the lookup steps below. Follow [Reply to the player](#reply-to-the-player) when you have the answer. For a reported failure, distinguish the documented case from the player's run. State which cause remains unconfirmed and what evidence would distinguish it.
3. For a request to make or change a mod, identify the target, the change, and the result the player can observe. For a vanilla resource pack, recommend the Terraria workspace and stop before creating a project. For a tModLoader mod, follow `setup-workspace` with `tml`. If setup is blocked, explain what is missing and stop. Once setup passes, use the closest reference and the lookup steps below to resolve facts that affect the proposal.
4. Reuse the bound project. If no project is bound, call `create_mod_folder` once. Wait for the call to succeed. For a new design or a change to agreed behavior, values or wording, follow `mod-page`. Write that proposal under `.preview/`.

   If a bug prevents the confirmed design from working, proceed directly to implementation in the bound project. Validate the fix. Test the fix. Skip the maintainer directory `scripts/` during mod sessions.
5. Show the proposal. End the turn. Before confirmation, the proposal page is the only authored deliverable. For art proposals only, make disposable proposal images locally under the bound project's `.preview/`. Use extracted originals and offline tools for those images.

   Until confirmation, prohibit paid generation, implementation, writes to `src/`, and installation. If the player changes the request, update the same page. Wait for confirmation of the revised design. Ask about the design alone. Never include installation in that question. Never write another project.

## Choose the gameplay guide

Read the guide for the behavior you need. Use existing game assets for visuals.

| Behavior | Guide |
|---|---|
| Movement, collision and hits of fired objects | [Projectiles](../projectile/SKILL.md) |
| Character abilities, stat modifiers and per-player behavior implemented with ModPlayer | [Player effects](../player/SKILL.md) |
| Enemies, spawns and loot | [NPCs](../npc/SKILL.md) |
| Boss encounters and phases | [Bosses](../boss/SKILL.md) |
| Residents, dialogue and shops | [Town NPCs](../town-npc/SKILL.md) |
| Blocks, furniture and placement | [Tiles](../tile/SKILL.md) |
| Changes to world generation rules in a mod | [World generation](../world-generation/SKILL.md) |
| World events, shared progress and persistent mod state | [World state](../world/SKILL.md) |
| Interface, overlays and key bindings | [UI and keybinds](../ui/SKILL.md) |

## Look up an open question

When the request depends on game mechanics, APIs, existing
implementations or patch targets, follow
[game-inspector](../game-inspector/SKILL.md).

Both inspectors default to tModLoader.dll, which includes
Terraria gameplay code and tModLoader APIs.

For inspect_game_api, use the following assembly selectors:

- `dll=game` for tModLoader.dll.
- `dll=engine` for FNA and ReLogic.
- `dll=hooks` for TerrariaHooks.
- `dll=all` for all four assemblies.

Use `targetDll` when the definition belongs to another assembly.
The source cache covers only tModLoader.dll.
Do not guess APIs or game behavior.

For gameplay, use the [inventory and Void Bag example](../../../docs/tml.md) to trace a candidate hook from its XML entry to each caller. Compare the requested case with a case that should stay unchanged.
For a Void Bag question, distinguish closing the storage window from toggling the item. Verify both item IDs and the stored item's eligibility.

1. Use the recorded installation. If its path is missing, follow `setup-workspace`.
2. Use the [documentation index](../../../docs/INDEX.md) to choose a table or wiki entry.
   - For IDs, stats and recipes, search the [game tables](../../../docs/game-data/INDEX.md) by name, key or ID. Read the header and matching rows.
   - For example, search `recipes.tsv` for `SwiftnessPotion`. Check the output column to distinguish recipes that produce it from recipes that use it.
   - For hooks, examples and in-game checks, read the matching row in the [tModLoader task map](../../../reference/tmodloader-wiki/INDEX.md).
   - For textures, use `find_game_asset`. For mod-created content, read the bound source.
   - If the build differs or the tables leave a question open, check the installed game with the tools below.
3. Prefer `inspect_game_api` for targeted questions. Check signatures and property accessors. Use `references` or `callees` to trace relationships. Use `decompile` to read a known type or method.
4. Use `inspect_game_code` for cross-file searches or when a current source dump is already available. Stop when the evidence answers the player's question. Record the build and relevant paths.

Use vanilla textures as references. Check the tModLoader drawing code before choosing a frame layout.

| Question | Tool and arguments |
|---|---|
| Where is the original texture? | `find_game_asset` with `{"action":"search","query":"Images/Inventory_Back"}` |
| How does the game check its size? | `inspect_game_api` with `{"action":"decompile","target":"Terraria.GameContent.VanillaContentValidator"}` |
| Which code assigns the validator? | `inspect_game_code` with `{"action":"search","target":"VanillaContentValidator"}` |
| Which previews belong together? | Use `find_game_asset` with `action=preview` and the returned IDs. |
| Which texture should the mod reference? | Check the source, path, dimensions and case before extraction. |

Distinguish vanilla results from Workshop results. A preview can be enlarged. Check the original dimensions before reusing a texture. Check the exact `tableKey` and `caseMismatch` before claiming the game enforces a size. A matching filename alone cannot establish a table entry.

## Implement the confirmed proposal

For gameplay changes, follow [multiplayer](../multiplayer/SKILL.md)
to keep single-player and multiplayer behavior compatible.

1. Adapt `reference/example_mod/clay_recipe/`. Write `build.txt` and C# under `src/<InternalName>/`.
2. Implement in the bound mod directory. Copy shared arrays or nested resources before changing them for one owner. For persisted changes, trace the save and load paths. Preserve existing save IDs when extending a mod. Keep the internal name stable when changing the display name.
3. Run `validate_mod` on the mod directory. Fix reported issues and repeat until it passes. A skipped build is incomplete.

## Test before delivery

Test the content you changed.

- Player presets. Read the saved character and check the requested changes.
- World presets. Inspect the selected world and check the requested changes.
- Gameplay code. Follow the tests below.

For mixed projects, use the applicable checks. The headless `world` command creates a new test world. It does not check a bundled world or character.

### Gameplay code

Test in tModLoader. Use disposable test worlds and characters. Never copy player saves from Terraria. Check the changed behavior, an unaffected case and restoration after disabling the mod.

1. After validation, follow the [runner instructions](../../../tools/headless-test/README.md). Keep all probes and test data outside the delivery tree.
2. Exercise the game action the player would use. Check loading, the changed behavior, and an unaffected case.

   For gameplay effects, adapt the [C# examples](../../../tools/headless-test/README.md#test-gameplay-effects) to the player's request. Add tests for specific conditions and interactions. Keep scripts in `.preview/tests/` inside the bound project.

   ```sh
   node tools/headless-test/run.ts your_mods/power_ring effect
   ```

   Use `--control` to compare behavior with and without the mod. The script receives a null target in the control phase.

3. Run the appropriate command from the workspace root. Replace the example path with the bound directory. For dirt to clay, use the approved quantity. For code that changes world generation or world state, use the second command.

```sh
node tools/headless-test/run.ts your_mods/clay_recipe recipe 7
node tools/headless-test/run.ts your_mods/clay_recipe world
```

4. For other recipes, write expected records to `.preview/recipes.json` and use `recipes` instead of `recipe 7`. Match the current package hash. Update the expectation after a quantity change. For persistence, verify the specific saved effect in a fresh process. The world probe checks only its own checkpoint.
5. If the probe fails, read the probe log. Fix the cause of the failure. If the mod changed, run `validate_mod` again. Repeat the failed probe. Check [documented discrepancies](../../../docs/traps.md) when the symptom matches.
6. Record observed values and log paths. Identify checks that remain pending, including headless gameplay on unsupported platforms and visible input or layout. Recipe registration alone cannot prove ingredient consumption. Separate build, server and client evidence. Update the result page in a writable bound project.

Trace each final texture for a new or changed item to the packaged file or the vanilla key in C#.
Follow [2d-art](../2d-art/SKILL.md) for the matching checks and [how-to-speak](../how-to-speak/SKILL.md) for the final reply.

## Install when requested

After validation and testing, report the result. Leave the game copy unchanged unless the player explicitly requested installation or an update for this version. If they did, follow `mod-installer` without asking again. Report isolated test results separately from observations in the player's installation.

## Reply to the player

Follow [how-to-speak](../how-to-speak/SKILL.md) for every player-facing reply.

- Answer simple questions directly and briefly.
- Use [mod-page](../mod-page/SKILL.md) for complex explanations, comparisons and design choices. Follow its directory and session rules.
- Explain what the player can see and do in the game.
- Lead with the result. Give the player a clear next action when needed.
- Keep technical details and investigation evidence available for follow-up questions.

Apply these rules to research findings, proposals, progress updates, failures and completed work.

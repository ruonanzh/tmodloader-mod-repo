---
name: player-preset
description: Create, inspect and edit tModLoader player presets. Covers appearance, stats, equipment, inventory, buffs, custom mod content and Player Mod Page feedback.
---

# Player presets

Use this skill to create or change a playable character in the bound project.

For new abilities, gameplay effects or per-player mechanics, follow
[player effects](../player/SKILL.md).

## Start with the character

Use the bound project. If none is bound, call `create_mod_folder`.

A vanilla player preset can use a project without C# source.
Keep each character under `players/<id>/`.
Keep the existing ID when editing a preset. Use a new ID and a distinct display name when creating another preset.

For a new design, present a [Mod Page](../mod-page/SKILL.md)
and wait for the player to confirm.

For an existing preset, use the character identified by the player
or the Player Mod Page. If several characters match, ask which one to edit.

## Find items and buffs

Use the [game tables](../../../docs/game-data/INDEX.md) to find
vanilla item IDs, equipment, stack sizes and buff IDs.

Use the project's internal mod name and content name for custom items
and buffs.

See the [player reference](../../../tools/player/README.md)
for supported fields, equipment slots and examples.

## Create a character

Write JavaScript in the project's `.preview/` directory.
Run the script from the workspace root.

For example, create a character with equipment, supplies and a buff.

```js
import { create, save } from "../../../tools/player/edit.mjs";

const player = await create({
  name: "Rowan",
  life: 200,
  maxLife: 200,
  mana: 80,
  maxMana: 80,
  hair: 3,
  hairColor: "#8B4513",
  inventory: [
    { slot: 0, id: 3507, stack: 1 },
    { slot: 1, id: 8, stack: 50 }
  ],
  armor: [
    { slot: 0, id: 89 },
    { slot: 1, id: 80 },
    { slot: 2, id: 76 }
  ],
  buffs: [
    { id: 2, time: 3600 }
  ]
}, {
  projectDir: "your_mods/adventure",
  id: "rowan"
});

const result = await save(player, { lang: "en" });
console.log(result);
```

Use zero-based slot numbers. Buff durations use game ticks.
60 ticks equal one second.

Use `zh` for Chinese pages and `en` for English pages.

## Edit a character

Open the existing `project.player.json` and change the requested fields.

For example, change the hair color and the vanity headgear.
Keep the equipped helmet.

```js
import { open, save } from "../../../tools/player/edit.mjs";

const player = await open(
  "your_mods/adventure/players/rowan/project.player.json"
);

player.hairColor = "#C0C0C0";

player.armor = [
  ...(player.armor ?? []).filter(item => item.slot !== 10),
  { slot: 10, id: 239 }
];

const result = await save(player, { lang: "en" });
console.log(result);
```

You can continue editing and save the same character again.
For questions, read the character without saving.

## Use custom mod content

Run `validate_mod` after changing the mod source.
Use `mod: true` to load the project's validated package.

```js
const player = await create({
  name: "Ember",
  inventory: [
    { slot: 0, mod: "EmberMod", name: "EmberSword" }
  ],
  buffs: [{ mod: "EmberMod", name: "EmberPower", time: 18000 }]
}, {
  projectDir: "your_mods/ember",
  mod: true
});

const result = await save(player, { lang: "en" });
```

To add mod content to an existing vanilla preset:

```js
const player = await open(manifest, { mod: true });
```

## Deliver the Player Mod Page

`save()` generates the `.plr` and `.tplr` files, reloads the character
in tModLoader and creates a Player Mod Page.

Check the returned summary and warnings against the player's request.
When all requested project changes are ready, run `validate_mod` to package them.

Include the Player Mod Page link in your reply.
Use the actual returned page path and the player's language.

```markdown
[View character](your_mods/adventure/.preview/player-rowan.modpage.html)
```

To regenerate a page from the last verified character data:

```sh
node tools/player/render.mjs --player "<manifest_path>" --lang zh
```

The player can select text to add comments or use the feedback area
to describe changes to the whole character.

## Revise from feedback

For `/page-annotated`, follow
[Read feedback and revise](../mod-page/SKILL.md#read-feedback-and-revise).

Read both the inline comments and `controls.playerFeedback`
in the `pi-page-feedback` block.

Use the page ID to identify the character.

```text
.preview/player-rowan.modpage.html
players/rowan/project.player.json
```

Apply the requested changes to the existing character and save it.
Link the updated page again.

If the page is already open, tell the player to click Reload.

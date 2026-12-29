---
name: 2d-mount
description: Prepare mount textures, animation frames, rider alignment and matching item and buff icons.
---

# Mount artwork

Follow [2D art](../2d-art/SKILL.md) for approval and delivery.
Use [mounts](../mount/SKILL.md) for movement, frame settings and rider offsets.

## Find a reference

Choose a vanilla mount with similar movement and rider position.
Find its item, riding buff and textures in [asset links](../../../docs/game-data/asset-links.tsv).
Use `find_game_asset` to compare them.

Example: compare the bee mount with its wings and icons.

`find_game_asset`

```json
{"action":"preview","keys":["Images/Item_2502","Images/Buff_132","Images/Mount_Bee","Images/Mount_BeeWings"]}
```

## Choose the layers

Start with one layer when it fits the design.
For a mount named `FrostBunny`, the default texture names include:

| File | Position |
|---|---|
| `FrostBunny_Back.png` | Behind the rider |
| `FrostBunny_Front.png` | In front of the rider |

Use `_BackExtra` or `_FrontExtra` for an additional layer.
A glow layer follows its base layer. For example, `_FrontGlow` pairs with `_Front`.

Check `Mount.Draw` for special cases. The bee body and wings can use different frames.
The UFO uses `Mount_UFOGlow` as its front extra layer.

## Prepare the animation

Prefer a [recolor](../2d-static/SKILL.md#recolor-an-image) of the complete sheet.
Keep the original frame order, margins and spacing.

Example: recolor the Bunny mount.

`find_game_asset`

```json
{"action":"extract","key":"Images/Mount_Bunny"}
```

`process_2d_asset`

```json
{"action":"recolor","type":"image","source":"<Mount_Bunny_png>","mode":"gradient","gradient":["#182849","#68BADA","#F2FFFF"],"out":"your_mods/star/.preview/bunny_v1.png"}
```

If the player requests AI animation, follow [character animation](../2d-animation/SKILL.md).
Prepare the mount without a rider. Keep the same canvas for all actions.
See [sprite sheets](../2d-sheet/SKILL.md#combine-character-animations) to combine actions before adding gaps.
Keep the same canvas for all mount layers.
Trim the layers together or keep their original dimensions.

The default draw code skips the last two rows of each frame cell.
The Bunny sheet is 62 × 434 pixels. Its seven cells are 62 pixels high.
Each cell displays 60 rows.
Set `textureWidth` and `textureHeight` to the full sheet size.
Check that each layer you use is visible while riding.

Example: add two transparent rows to each frame of a tightly packed sheet.
Run this example from the workspace root. Use the actual frame count.
Skip this step if the sheet already has the gap.

```sh
node tools/art-card/examples/mount-sheet.mjs your_mods/star/.preview/run_v1.png 7 your_mods/star/.preview/run_mount_v1.png
```

For a mount that walks on the ground, measure the feet on the body layer.
Include the frame gap when measuring the cell.
Adjust `yOffset` by the distance from the feet to the ground in the riding preview.
Check the rider separately.

Example: check the Bunny mount without the rider.

`preview_2d_asset`

```json
{"type":"on_ground","source":"your_mods/star/.preview/bunny_v1.png","frames":7}
```

## Align the rider

Compare the saddle position across frames.
Use `xOffset` and `yOffset` for the mount and `playerYOffsets` for each rider pose.
Check both directions, ground contact and the transition into the air.

## Inventory and buff icons

Use [icons](../2d-icon/SKILL.md) for the summoning item and riding buff.
The Bunny mount uses a carrot as its item icon.

`find_game_asset`

```json
{"action":"preview","keys":["Images/Item_2428","Images/Buff_128","Images/Mount_Bunny"]}
```

## Check and deliver

Example: check the entire sheet with `preview_2d_asset`.

`preview_2d_asset`

```json
{"type":"image","source":"your_mods/star/.preview/bunny_v1.png"}
```

Use the same frame numbers and rider offsets as in the mod.
The two preview images show the first pose of the first action.

`preview_2d_asset`

```json
{"type":"mount","source":{"back":"your_mods/star/.preview/bunny_v1.png"},"frames":7,"heightBoost":20,"playerYOffsets":[14,14,16,18,22,22,14],"actions":{"Run":[0,1,2,3,4,5,6]}}
```

`preview_2d_asset`

```json
{"type":"mount","source":{"back":"your_mods/star/.preview/bee_v1.png","backExtra":"your_mods/star/.preview/wings_v1.png"},"frames":11,"heightBoost":16,"playerYOffsets":16,"actions":{"Flight":[5,6,7,8,9,10],"Idle":[0]}}
```

Check the rider and layer order in the Mount Art Card.
For approved game client tests, compare the result with the riding preview.
Share the Mount Art Card, the selected sheet and the icons. Include the Animation Art Card when available.
Use the mounted character PNG in chat and on the Mod Page.

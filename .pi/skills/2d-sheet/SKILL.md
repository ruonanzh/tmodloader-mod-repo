---
name: 2d-sheet
description: Measure a Terraria sprite sheet, map replacement frames or preview layered sprites.
---

# Terraria sprite sheets

Follow [2D art](../2d-art/SKILL.md) for approval, integration and validation.

## Measure the original

Use `find_game_asset` to compare or extract original textures.
Search by name when the resource key is unknown.

Example: compare three ore tile sheets.

```json
{
  "action": "preview",
  "source": "vanilla",
  "keys": [
    "Images/Tiles_6",
    "Images/Tiles_7",
    "Images/Tiles_8"
  ]
}
```

Measure and sample colors from the original-size PNG.
Use `inspect_game_api` and `inspect_game_code` to verify the loading key, registration and draw calls.
Record the canvas, sampled rectangles, grid origin, pixel block size, anchor, flips, layers and related files.
For sheets, map each state to its frame, stride and visible area. Never infer frame count from aspect ratio.

## Assemble locally

Use a local script from the workspace root. Import `decodePng` and `encodePng` from `.pi/lib/art-png.ts`.
Use `cut` from `.pi/lib/battle-art.ts` to extract a rectangle in PNG pixels.
For existing layouts, `.pi/lib/battle-art-tool.ts` exports `assemble`. Check the layout against the draw calls.
Keep the original intact. Write a new PNG in the bound project and compare changed cells and gaps.

Item_75 has eight cells. Each cell is 22 by 26 pixels. The visible area is 22 by 24.
With a 26-pixel stride, cell 3 begins at y=78. Preserve the two gap rows.
For layered previews, composite from back to front. Check timing, dyes, alignment and occlusion in the client.

## Combine character animations

Use a common frame size, character scale and anchor for actions that share a vertical sprite sheet.

Compare matching poses before assembly.

- Ground characters. Compare the torso and planted feet.
- Flying characters. Compare the torso or wing roots.
- Mounts. Compare the saddle position.

Apply the same adjustment to every frame of an action.
Preserve movement within the action.

### Match the frame size

Example: place a 172 by 152 flight frame on a 224 by 152 canvas.

```javascript
const canvas = newImage(224, 152);
blitNearest(canvas, flightFrame, 26, 0, 1);
```

### Preserve pixel scale

Use the same starting frame, game frame size and
pixel block size for all actions of a character.

Keep the original pixel grid when combining sheets.
Use transparent padding and position offsets to
align frames.

For separate textures, adjust the drawing origin
in the game code.

### Match an anchor

Example: the target anchor is (42, 54). The current anchor is (46, 54).

```javascript
const dx = 42 - 46;
const dy = 54 - 54;
```

Move every frame of the action by the same offset.
Check for clipping at the frame edges.
Adapt the [alignment example](../../../tools/art-card/examples/align-actions.mjs) to the selected poses.

### Assemble the sheet

Example: combine eight walking frames and six attack
frames of the same size.

- Walk: frames 0 through 7.
- Attack: frames 8 through 13.

Adapt the [assembly example](../../../tools/art-card/examples/combine-actions.mjs)
to the character's frame layout and drawing code.

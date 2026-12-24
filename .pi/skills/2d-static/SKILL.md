---
name: 2d-static
description: Find a visual reference, recolor a PNG or generate a static Terraria image from game art and an optional player image.
---

# Static images

Follow [2D art](../2d-art/SKILL.md) for approval, integration and validation.
For item icons and food textures, follow [item art](../2d-item/SKILL.md).

Adapt the examples to the player's request and the bound project.

## Find a reference

For a replacement, use the original texture.

For new artwork, search for similar vanilla images with `find_game_asset`.
Compare the candidates by shape, pixel density and material.
The colors can differ from the requested design.

Example: find a reference for a flaming longsword.

```json
{"action":"search","source":"vanilla","type":"Item","query":"Volcano"}
```

Compare the blade, crossguard and grip.
Extract the selected PNG at its original size.

For a reference from a [sprite sheet](../2d-sheet/SKILL.md), select the relevant frame.

Check the drawing code if the texture layout or pixel size is unclear.

AI-generated images can lose detail when the longest side is 30 pixels or less.
For small images, prefer a simple silhouette, clear contrast and a few large details.
Consider recoloring a similar vanilla image.

## Recolor an image

Use `process_2d_asset` for offline recoloring.
Use `map` for exact colors, `hue` to preserve shading or `gradient` for a color ramp.
Use a mask for selected pixels.

Example: two flame colors for the same sword.

```json
{
  "action": "recolor",
  "type": "image",
  "source": "your_mods/flame/.preview/volcano.png",
  "mode": "hue",
  "targetColor": "#FF4500",
  "out": "your_mods/flame/.preview/sword_v1.png"
}
```

```json
{
  "action": "recolor",
  "type": "image",
  "source": "your_mods/flame/.preview/volcano.png",
  "mode": "hue",
  "targetColor": "#7B42FF",
  "out": "your_mods/flame/.preview/sword_v2.png"
}
```

## Generate a static image

Use `generate_2d_asset` only when the player explicitly requests AI generation.
Confirm each paid request separately.

Describe the subject, shape, materials and colors.
Use the game reference for the visual style and pixel scale.

The tool automatically fits the visible subject to the target image and preserves its aspect ratio.

### Game reference

Example: a flaming longsword with an obsidian crossguard.

```json
{
  "action": "generate",
  "type": "image",
  "reference": "your_mods/flame/.preview/volcano.png",
  "prompt": "A flaming longsword with a white-hot blade, curling orange and crimson flames along both edges, a dark obsidian crossguard set with a glowing ruby, and a black leather grip.",
  "out": "your_mods/flame/.preview/sword_v3.png"
}
```

### Player reference

Use the player's image as the primary design reference.

Example: a flaming longsword based on the player's drawing.

```json
{
  "action": "generate",
  "type": "image",
  "reference": "your_mods/flame/.preview/volcano.png",
  "playerRef": "your_mods/flame/.preview/player_sword.png",
  "prompt": "A flaming longsword with a white-hot blade and red flames.",
  "out": "your_mods/flame/.preview/sword_v4.png"
}
```

### Specific colors

Supply a palette only when the design requires specific colors.

Example: a flaming longsword with a limited color palette.

```json
{
  "action": "generate",
  "type": "image",
  "reference": "your_mods/flame/.preview/volcano.png",
  "prompt": "A flaming longsword with a red blade, golden flames and a dark grip.",
  "palette": [
    "#241820",
    "#641828",
    "#C43822",
    "#F87820",
    "#FFD85C",
    "#FFFAC8"
  ],
  "out": "your_mods/flame/.preview/sword_v5.png"
}
```

## Process a saved image

Use `generate_2d_asset` to process the cached PNG offline.

Example: change the flame colors of a generated sword to purple.

```json
{
  "action": "finish",
  "type": "image",
  "source": "your_mods/flame/.preview/art-<job_id>/raw.png",
  "palette": [
    "#18142A",
    "#34205C",
    "#6233A3",
    "#975BE0",
    "#CF9FFF",
    "#F6E8FF"
  ],
  "out": "your_mods/flame/.preview/sword_v6.png"
}
```

Use the returned file paths.
Check the finished image at native size.

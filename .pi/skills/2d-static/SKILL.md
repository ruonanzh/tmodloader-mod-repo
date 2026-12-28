---
name: 2d-static
description: Recolor a PNG or generate a static Terraria image from a prompt, game art or a player image.
---

# Static images

Follow [2D art](../2d-art/SKILL.md) for approval, integration and validation.
For item icons and food textures, follow [item art](../2d-item/SKILL.md).

Adapt the examples to the player's request and the bound project.

## Find a reference

For a replacement, check the original texture for dimensions and layout.

For AI generation, use only a vanilla Terraria texture as `reference`.
Use `find_game_asset` to compare candidates by shape, pixel density and material.

The colors can differ from the requested design.
If no suitable reference is available, generate from the prompt.

Example: find a reference for a flaming longsword.

`find_game_asset`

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
Use a mask for selected pixels.

### Map

Replace specific colors. Keep other colors unchanged.

Example: brighten the highlights on a flame sword.

`process_2d_asset`

```json
{
  "action": "recolor",
  "type": "image",
  "source": "your_mods/flame/.preview/volcano.png",
  "mode": "map",
  "map": {
    "#FFD746": "#FFF4A0",
    "#FFF476": "#FFFFFF"
  },
  "out": "your_mods/flame/.preview/sword_v1.png"
}
```

### Hue

Change the hue and preserve shading. Gray pixels stay gray.

Example: change the flame sword to purple.

`process_2d_asset`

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

### Gradient

Map brightness to colors from dark to light.
This also works on grayscale images.

Example: give the flame sword an icy blue palette.

`process_2d_asset`

```json
{
  "action": "recolor",
  "type": "image",
  "source": "your_mods/flame/.preview/volcano.png",
  "mode": "gradient",
  "gradient": ["#07182C", "#127BC5", "#9CEFFF", "#FFFFFF"],
  "out": "your_mods/flame/.preview/sword_v3.png"
}
```

## Generate a static image

Use `generate_2d_asset` only when the player explicitly requests AI generation.
Confirm each paid request separately.

Describe the subject, shape, materials and colors.
Use a vanilla texture for the visual style and pixel scale when available.

The tool automatically fits the visible subject to the target image and preserves its aspect ratio.

### Game reference

Example: a flaming longsword with an obsidian crossguard.

`generate_2d_asset`

```json
{
  "action": "generate",
  "type": "image",
  "reference": "your_mods/flame/.preview/volcano.png",
  "prompt": "A flaming longsword with a white-hot blade, curling orange and crimson flames along both edges, a dark obsidian crossguard set with a glowing ruby, and a black leather grip.",
  "out": "your_mods/flame/.preview/sword_v3.png"
}
```

### Without a reference

Example: generate a flaming sword at a specific size.

`generate_2d_asset`

```json
{
  "action": "generate",
  "type": "image",
  "prompt": "A pixel art flaming longsword with a white-hot blade and a dark grip.",
  "size": [48, 48],
  "out": "your_mods/flame/.preview/sword_v4.png"
}
```

Example: use the default 32 × 32 size.

`generate_2d_asset`

```json
{
  "action": "generate",
  "type": "image",
  "prompt": "A pixel art flame emblem with a bright yellow center.",
  "out": "your_mods/flame/.preview/emblem_v1.png"
}
```

### Player reference

Pass the player's image as `playerRef` for the design.
You can also supply a vanilla texture as `reference` for the style.

Example: a flaming longsword based on the player's drawing.

`generate_2d_asset`

```json
{
  "action": "generate",
  "type": "image",
  "playerRef": "your_mods/flame/.preview/player_sword.png",
  "prompt": "A pixel art flaming longsword with a white-hot blade and red flames.",
  "size": [48, 48],
  "out": "your_mods/flame/.preview/sword_v5.png"
}
```

### Specific colors

Supply a palette only when the design requires specific colors.

Example: a flaming longsword with a limited color palette.

`generate_2d_asset`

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
  "out": "your_mods/flame/.preview/sword_v6.png"
}
```

## Process a saved image

Use `generate_2d_asset` to process the cached PNG offline.

Example: change the flame colors of a generated sword to purple.

`generate_2d_asset`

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
  "out": "your_mods/flame/.preview/sword_v7.png"
}
```

Use the returned file paths.
Check the finished image at native size.

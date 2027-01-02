---
name: 2d-art
description: Choose a Terraria pixel art workflow for a texture specification, recolor, new design or visual check. Review and integrate approved artwork.
---

# Terraria pixel art

Read [mod-creator](../mod-creator/SKILL.md) first.

The preferred way to create new artwork is to find
a suitable vanilla texture and recolor it with
`process_2d_asset`.

Choose a texture with a similar shape and purpose.
The original colors can differ from the player's request.

Reuse the original texture when it already fits.

Draw artwork with a script only as a last resort,
when no suitable vanilla texture is available.

Use AI image generation only when the player explicitly requests it.

Preserve the original dimensions, transparency and frame layout
when replacing an existing texture.

For a specification question, give the resource key, pixel dimensions and a matching original sample. Stop without creating a project.

## Use player images

Use the original attachment file.
The image shown in chat may have a different size or format.

Example: inspect an attached PNG before a project is bound.

`preview_2d_asset`

```json
{
  "type": "image",
  "source": "<player_attachment_path>"
}
```

Example: compare one character PNG with the Guide before a project is bound.

`preview_2d_asset`

```json
{"type":"animation","source":"<player_attachment_path>","frame":0,"onGround":true}
```

After binding the project, use `preview_2d_asset` to inspect
and save the original PNG.

Example: save a player-supplied sprite sheet.

`preview_2d_asset`

```json
{
  "type": "image",
  "source": "<player_attachment_path>",
  "out": "your_mods/star/.preview/player_fox.png"
}
```

Use the returned PNG path for subsequent artwork and revisions.
Keep the original PNG unchanged.

When editing a finished PNG supplied by the player,
keep its dimensions unless the player requests a different size.

## Choose a route

Choose by what the player sees. Check the drawing code if ownership is unclear.

- [Items](../2d-item/SKILL.md) for new or changed items, including items that reuse game art.
- [Terrain and walls](../2d-tile/SKILL.md) for terrain blocks, grass and background walls. Generation also creates the inventory icon.
- [Furniture](../2d-furniture/SKILL.md) for furniture sprites, directions and states. Generation also creates the inventory icon.
- [Plants and trees](../2d-tile/SKILL.md#plants-and-trees) for existing plant sprites and tree textures.
- [Enemies, critters and bosses](../2d-npc/SKILL.md) for sprite sheets, movement, body parts and boss phases.
- [Town NPCs](../2d-town-npc/SKILL.md) for residents, town pets, variants, walk cycles and map heads.
- [Projectiles](../2d-projectile/SKILL.md) for arrows, bullets, magic projectiles, pets, minions and sentries.
- [Equipment](../2d-equipment/SKILL.md) for armor, vanity items, wings and accessories. Recolor the vanilla icon and worn textures by default.
- [Hair](../2d-hair/SKILL.md) for normal and under-hat styles.
- [Player skin](../2d-player-skin/SKILL.md) for shared base parts.

Use `preview_2d_asset` with `wearable` to check these layers together on a character.
- [Visual effects](../visual-effects/SKILL.md#choose-the-artwork) for particles, flames, glow and trails.
- [Biomes](../biome/SKILL.md#scene-artwork) for backgrounds, water and weather.
- [Icons](../2d-icon/SKILL.md) for inventory icons, status icons, NPC and boss map heads, and mod icons.
- [Mounts](../2d-mount/SKILL.md) for mount layers, riding previews and matching icons.
- [UI](../ui/SKILL.md#ui-and-mod-artwork) for panels, HUD elements and presentation artwork.

Use [static images](../2d-static/SKILL.md) to recolor
an image or a complete sprite sheet, or to generate
or check a static image.

Read [scripted drawing](../2d-drawing/SKILL.md)
when you need to draw new artwork or redraw part of a sprite.

Use [character animation](../2d-animation/SKILL.md)
to create and approve a starting frame for an NPC,
enemy, boss, pet, minion or mount.

Use [sprite sheets](../2d-sheet/SKILL.md) for multiple frames, layers or fixed sprite positions.

## Find a vanilla reference

Choose a vanilla asset that the game uses in the same way
as the requested artwork.

Match the asset type, drawing method and frame layout first.
Use additional references for shape, materials, colors and details.

Search by English or Simplified Chinese name.
One name can match several textures.

### Reference examples

| Artwork | Vanilla reference example |
|---|---|
| Inventory icon | `Images/Item_156` |
| Animated item | `Images/Item_520` |
| Food | `Images/Item_4037` |
| Helmet or hat | `Images/Armor_Head_26` |
| Chest armor | `Images/Armor/Armor_1` |
| Leg armor | `Images/Armor_Legs_1` |
| Worn accessory | `Images/Acc_Shield_1` |
| Wings | `Images/Wings_25` |
| Hair | `Images/Player_Hair_65` |
| Player body | `Images/Player_0_0` |
| Terrain | `Images/Tiles_1` |
| Grass | `Images/Tiles_2` |
| Furniture | `Images/Tiles_15` |
| Background wall | `Images/Wall_5` |
| Enemy or boss | `Images/NPC_4` |
| Town NPC | `Images/TownNPCs/Guide_Default` |
| Projectile or pet | `Images/Projectile_380` |
| Mount | `Images/Mount_Bunny` |
| Buff | `Images/Buff_2` |
| Dust | `Images/Dust` |

Example: find references for a shield with a diamond emblem.

`find_game_asset`

```json
{"action":"search","query":"Cobalt Shield"}
```

`find_game_asset`

```json
{"action":"search","query":"Diamond","type":"Item"}
```

Compare the inventory icon, worn shield and diamond.

`find_game_asset`

```json
{
  "action": "preview",
  "keys": [
    "Images/Item_156",
    "Images/Acc_Shield_1",
    "Images/Item_182"
  ]
}
```

Use the shield for dimensions and placement.
Use the diamond for the emblem design.

Example: find a reference for a new wooden chair.

`find_game_asset`

```json
{"action":"search","query":"Wooden Chair","type":"Tiles"}
```

Check the furniture style and frame layout in
[game data](../../../docs/game-data/INDEX.md).

## Choose a tool

Use `find_game_asset` to find, compare and extract game textures.
When the shape is important, browse the original textures by type.
For sprite sheets, see [compare single frames](../2d-sheet/SKILL.md#compare-single-frames).
In recolor examples, replace placeholders such as `<Projectile_1_png>` with the extracted `item.png` path.
Use `generate_2d_asset` for requested AI artwork, offline finishing and video recovery.
Use `process_2d_asset` for recoloring, pixel grid repair, optional outlines, item animation and video frame selection.
Use `preview_2d_asset` with `type: "image"` to check a PNG or a complete sprite sheet.
For exact drawing coordinates, see [individual frames and the pixel grid](../2d-drawing/SKILL.md#inspect-one-frame).
Use `animation` to play a character sheet. Add `frame` to inspect one pose without a card.
Use `onGround` for a ground comparison with `animation`, `furniture` or `mount`.
Use the matching art type for an Art Card.

Reuse the Art Card returned by an art tool when it already
shows the selected artwork.

| Type | Artwork | Generate | Process | Preview |
|---|---|:---:|:---:|:---:|
| `image` | General artwork | Yes | Yes | Yes |
| `item` | Static item icons | Yes | Yes | Yes |
| `animated_item` | Animated item icons | Yes | Yes | Yes |
| `animation` | Character poses and animations | No | No | Yes |
| `food` | Food sheets | Yes | Yes | Yes |
| `furniture` | Furniture | Yes | Yes | Yes |
| `block` | Terrain blocks | Yes | Yes | Yes |
| `grass` | Grass and terrain surfaces | Yes | Yes | Yes |
| `wall` | Background walls | Yes | Yes | Yes |
| `wearable` | Equipment, hair and player body parts | No | No | Yes |
| `mount` | Riding preview | No | No | Yes |
| `first_frame` | Character starting frames | Yes | No | No |
| `video` | Character animation | Yes | Yes | No |

For custom layouts, follow [sprite sheets](../2d-sheet/SKILL.md).
Use the same selected PNG for scene previews and packaging.

## Agree on the design

Follow the proposal and confirmation rules in mod-creator.

For image generation, use only vanilla Terraria textures
as the style reference (`reference`).
Use `playerRef` for images supplied by the player.
Do not draw or generate reference images.
If no suitable vanilla texture is available, generate from the prompt
when the tool supports it.

After confirmation, create the artwork in the bound project's
`.preview/` directory.

Reuse the player's approved artwork and palette.

Wait for separate confirmation of each paid request. On refusal or cancellation, stop.
Keep any job ID and verify the outcome before another submission. Never save credentials.
For local corrections, reuse the cached PNG offline. If processing is blocked, follow the reported NEXT.
If generation is unavailable, use an approved local image or report the missing input.

## Review the artwork

Review the result at native size.
For a recolor, check the changed area and the parts
that the player wants to keep.

For new artwork, check silhouette, shading,
pixel scale and transparency.

Check the revised PNG with `preview_2d_asset`. Use `image` for a sheet with a custom layout.
Compare the finished PNG with a vanilla texture of the same type.

Example: compare a custom sprite with the vanilla Wooden Arrow.

`preview_2d_asset`

```json
{"type":"image","source":"your_mods/star/.preview/arrow_v1.png","compareKey":"Images/Projectile_1"}
```

If the preview reports an inconsistent 2 × 2 grid,
check the reference and see [pixel grid repair](../2d-drawing/SKILL.md#repair-the-pixel-grid).
For animations, check transitions and the loop. Verify that untouched regions and empty cells remain unchanged.
Use [mod-page](../mod-page/SKILL.md) for annotations and revisions.
Keep the previous valid result until the revision passes.

## Integrate and test

Package only approved game files. Keep comparisons and working files in `.preview/`.

- For a reused texture, check the vanilla key and the tModLoader drawing code.
- For a new texture or custom drawing, put the PNG under `src/<InternalName>/`. Verify the tModLoader texture binding in code.

For a new or changed item that uses a vanilla texture directly, follow [item art](../2d-item/SKILL.md).
Use only the files returned for the selected design.

Run `validate_mod` and follow [mod-creator](../mod-creator/SKILL.md) for testing and delivery.
For approved game client tests, check loading, the affected view,
an unchanged case and restoration after disabling the change.
If the client differs from the preview, verify the packaged path and drawing code. Restore the previous result if the revision fails.
Report build and server evidence separately from client observations. Include log or screenshot paths and list pending visual checks.

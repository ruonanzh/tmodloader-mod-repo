---
name: 2d-item
description: Create or check Terraria item art for inventory slots, world drops, held items, animated icons and food platters.
---

# Item art

Follow [Terraria pixel art](../2d-art/SKILL.md) for design approval and paid requests.
For a specification question, give the texture key, dimensions and sampled frames. Stop there.

## Shared textures

Inventory icons, world drops and held items may share the same texture.
Replacing that texture can change how the item looks in all three places.
See [icons](../2d-icon/SKILL.md#inventory-icons) for inventory icon references.

## Find a reference

For an existing item, check its original texture for dimensions and frame layout.

For AI generation, use only a vanilla item's texture as `reference`.
Choose an item with a similar shape and size.
Use `find_game_asset` to find candidates.
A higher `score` means a closer name match.

Example: find a reference for a roast duck wrap.

`find_game_asset`

```json
{"action":"search","source":"vanilla","type":"Item","query":"roast duck wrap"}
```

Example: compare the Ice Sickle and Death Sickle.

`find_game_asset`

```json
{
  "action": "preview",
  "source": "vanilla",
  "keys": ["Images/Item_1306", "Images/Item_1327"]
}
```

Example: extract a known item texture.

`find_game_asset`

```json
{"action":"extract","source":"vanilla","key":"Images/Item_1306"}
```

Choose the closest vanilla texture.
If none are suitable, you can generate the icon without a reference.

## Item with a static icon

Use a single PNG for an item whose icon stays the same, such as a sword or pendant.
If the reference contains several frames, select the frame you want to use as the icon.

Use `process_2d_asset` for recoloring.
For a static icon, crop the visible part of the frame. The Fallen Star uses 24 of the 26 rows in each cell.
Replace the example input paths with the selected PNG paths. Save outputs in the bound project.

`process_2d_asset`

```json
{"action":"recolor","type":"item","source":"your_mods/star/.preview/original.png","crop":[0,0,22,24],"mode":"hue","targetColor":"#3366FF","out":"your_mods/star/.preview/star_v1.png"}
```

`process_2d_asset`

```json
{"action":"recolor","type":"item","source":"your_mods/star/.preview/original.png","crop":[0,0,22,24],"mode":"hue","targetColor":"#9933FF","out":"your_mods/star/.preview/star_v2.png"}
```

## Item with an animated icon

An animated icon cycles through frames stacked vertically in one PNG.

For simple effects, animate a single icon offline.
For distinct poses, use an existing animation sheet or follow
[Item art generation](#item-art-generation).

For custom animations, see [sprite sheets](../2d-sheet/SKILL.md).
A new vertical animation sheet needs two transparent pixel rows
after each frame.

### Animate a static icon

Example: make a crystal sparkle with `process_2d_asset`.

`process_2d_asset`

```json
{
  "action": "animate",
  "type": "item",
  "source": "your_mods/star/.preview/star_v2.png",
  "animation": "twinkle",
  "frames": 8,
  "duration": 1,
  "out": "your_mods/star/.preview/star_loop.png"
}
```

| Effect | Motion | Frames | Seconds |
| --- | --- | --- | --- |
| `glow` | Gradual lighting | 8 | 2 |
| `twinkle` | Sparkles | 6 | 1.5 |
| `pulse` | Quick beat | 6 | 0.6 |
| `shine` | Moving highlight | 8 | 2 |

### Recolor an animation sheet

Example: recolor a four-frame soul animation.

`process_2d_asset`

```json
{
  "action": "recolor",
  "type": "animated_item",
  "source": "your_mods/spirit/.preview/soul.png",
  "mode": "hue",
  "targetColor": "#318CFF",
  "frames": 4,
  "duration": 0.4,
  "out": "your_mods/spirit/.preview/soul_v1.png"
}
```

## Item as food in the game

A three-state food texture contains three equal rows in one PNG.
The game selects a row based on where the food appears.
The rows do not play in sequence.

| Row | Where the food appears | Pixels used |
| --- | --- | --- |
| Top | Inventory and world drops | All except the bottom two pixel rows |
| Middle | In the player's hand | Full row |
| Bottom | On a food platter | Full row |

Use `process_2d_asset` to recolor an existing food sheet.
Keep all three rows together.

Example: recolor a vanilla apple.

`process_2d_asset`

```json
{
  "action": "recolor",
  "type": "food",
  "source": "your_mods/apple/.preview/apple.png",
  "mode": "hue",
  "targetColor": "#783CFF",
  "out": "your_mods/apple/.preview/apple_v1.png"
}
```

For custom layouts, see [sprite sheets](../2d-sheet/SKILL.md).

## Item art generation

Use AI-generated artwork only when the player explicitly requests it.
Call `generate_2d_asset` after paid confirmation.

For animated items and food, the tool automatically applies
a shared 24-color palette and colored outlines.
Supply a palette only when the design requires specific colors.

### Item icon

Follow [static images](../2d-static/SKILL.md) for reference selection.

Example: a flaming longsword.

`generate_2d_asset`

```json
{
  "action": "generate",
  "type": "item",
  "reference": "your_mods/flame/.preview/volcano.png",
  "prompt": "A flaming longsword with a white-hot blade, curling orange and crimson flames along both edges, a dark obsidian crossguard set with a glowing ruby, and a black leather grip.",
  "out": "your_mods/flame/.preview/sword_v3.png"
}
```

Example: a new magic book without a game reference.

`generate_2d_asset`

```json
{
  "action": "generate",
  "type": "item",
  "prompt": "A pixel art spell book with a violet leather cover, gold corners and a glowing cyan rune.",
  "size": [28, 32],
  "out": "your_mods/book/.preview/book_v1.png"
}
```

### Animated item

Describe the subject and one complete motion cycle.
Identify the parts that move and the parts that stay in place.

Use a similar vanilla item as a reference when available.
A single frame is sufficient.

The tool generates four frames and assembles the game PNG.

Example: a magic book that turns its own pages.

`generate_2d_asset`

```json
{
  "action": "generate",
  "type": "animated_item",
  "reference": "your_mods/book/.preview/spell_tome.png",
  "prompt": "An open magic book with a violet leather cover, gold corners and glowing cyan runes. One page turns from right to left. Keep the cover in place.",
  "out": "your_mods/book/.preview/book_v1.png"
}
```

Example: a spirit flame without a reference.

`generate_2d_asset`

```json
{
  "action": "generate",
  "type": "animated_item",
  "prompt": "A floating blue spirit flame with a bright cyan core. The flame flickers left, rises, bends right and returns toward its starting shape.",
  "size": [24, 28],
  "duration": 0.6,
  "out": "your_mods/spirit/.preview/flame_v1.png"
}
```

### Food

Describe the food as a single subject.
The tool supplies the style reference and creates all three rows.

Example: a blueberry burger.

`generate_2d_asset`

```json
{
  "action": "generate",
  "type": "food",
  "prompt": "A double cheeseburger with blueberry cream, fresh blueberries and golden sesame buns.",
  "out": "your_mods/burger/.preview/burger_v1.png"
}
```

Example: a strawberry cake based on the player's design.

`generate_2d_asset`

```json
{
  "action": "generate",
  "type": "food",
  "playerRef": "your_mods/cake/.preview/player_design.png",
  "prompt": "A slice of strawberry shortcake with fresh cream.",
  "out": "your_mods/cake/.preview/cake_v1.png"
}
```

## Integrate item art into tModLoader

Use the finished PNG as the item's texture.
By default, place the PNG beside the ModItem class with the same name.

### Static icon

A single static icon needs no animation registration.

### Animated icon

Register the animation in `SetStaticDefaults()`.
Use the frame count and ticks per frame from the finished animation.

For example, for a four-frame animation with six ticks per frame:

```csharp
public override void SetStaticDefaults()
{
    Main.RegisterItemAnimation(Type, new DrawAnimationVertical(6, 4));
    ItemID.Sets.AnimatesAsSoul[Type] = true;
}
```

The first line animates the inventory icon.
The second line also plays the animation when the item is on the ground.
Omit the second line if the player wants a static ground sprite.

### Food

For generated food, use the finished three-row PNG directly.
For a three-row food texture, register the three states in `SetStaticDefaults()`.

```csharp
public override void SetStaticDefaults()
{
    ItemID.Sets.IsFood[Type] = true;
    Main.RegisterItemAnimation(Type, new DrawAnimationVertical(int.MaxValue, 3));
}
```

The three rows represent the inventory icon, held food and plated food.
`int.MaxValue` keeps the inventory icon on the first frame.

Use `Item.DefaultToFood()` in `SetDefaults()` to configure the eating behavior and buff.

## Deliver the design card

Before delivery, check the finished icon against the player's requested item and design.
Direct reuse of an unchanged vanilla texture requires no Art Card.

Reuse the Art Card when it shows the finished artwork.
For an existing PNG without a matching card, use `preview_2d_asset`.

For animated items, check the loop in the returned APNG. Use the Art Card to check the inventory and world views.

Example: an existing item icon.

`preview_2d_asset`

```json
{"type":"item","source":"your_mods/star/.preview/star_v1.png"}
```

Example: an existing animated item.

`preview_2d_asset`

```json
{
  "type": "animated_item",
  "source": "your_mods/book/.preview/book_v1.png",
  "frames": 4,
  "duration": 0.4
}
```

Example: an existing food sheet.

`preview_2d_asset`

```json
{"type":"food","source":"your_mods/burger/.preview/burger_v1.png"}
```

Check the finished icon and Art Card against the player's requested design.

Share the returned Art Card and finished PNG links with the player.
Use the actual returned paths and translate the labels into the player's language.

```md
[Item Art Card](your_mods/star/.preview/star_v1.modpage.html)

[Finished PNG](your_mods/star/.preview/star_v1.png)
```

Show the current version and explain any suggested changes. Wait for approval before revising the artwork.
Use [Mod Page](../mod-page/SKILL.md) feedback to identify the view and frame to revise.
Keep the previous version. Use a new output path and repeat the checks and delivery for each revision.

For approved game client tests, check loading, each affected view,
an unchanged item and restoration after disabling the change.
Report client observations separately from simulations and compilation results. If a view differs, check the binding and sampled rectangle.

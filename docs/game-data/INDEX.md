# Terraria game data for code mods

[Version and row counts](manifest.json) identify the Terraria and tModLoader builds used for this snapshot.
The tables record the base content loaded by tModLoader with no player mods. A separately installed Terraria release can have different IDs and recipes.

Each UTF-8 TSV file has a header and one record per line. Where present, `key` is the internal name. A key can have several variants.
The `en` and `zh` columns contain runtime names in English and Simplified Chinese where available.
Missing names are blank. IDs include reserved entries. They do not establish that players can obtain an item.

Tile and wall names are display labels, not unique identifiers. Use the ID or key for lookups.
The exporter combines map legend entries and placeable item names. Natural walls use the related wall name with a prefix.
Shared tile IDs use a general name. The World Editor uses Simplified Chinese labels for both Chinese locales.

## Tables

| File | Contents |
| --- | --- |
| [Items](items.tsv) | ItemID, stack limits, value, combat stats, consumables, placement and equipment slots |
| [Equipment](equipment.tsv) | Items with armor slots, accessories and mounts, including vanity equipment |
| [Foods](foods.tsv) | Items marked by ItemID.Sets.IsFood |
| [Recipes](recipes.tsv) | Output, quantities, ingredients, crafting stations, groups and conditions |
| [Recipe groups](recipe-groups.tsv) | Representative item and accepted alternatives |
| [NPCs](npcs.tsv) | NPC net IDs, including negative variants. The type column identifies the base type. All three NPC tables include `npcFrameCount` from `Main.npcFrameCount[type]`. |
| [Enemies](enemies.tsv) | NPCs with both friendly and critter flags false. Includes boss parts and special entities. |
| [Bosses](bosses.tsv) | NPCs with boss or countsAsBoss set. A fight can have multiple entries. |
| [Projectiles](projectiles.tsv) | ProjectileID, friendly and hostile flags, AI style, penetration, lifetime and collision |
| [Buffs](buffs.tsv) | BuffID, debuffs, pets and light pets |
| [Tiles](tiles.tsv) | TileID, including crafting stations and terrain |
| [Tile objects](tile-objects.json) | Furniture dimensions, directions, anchors and frame offsets by tile key and style |
| [Terrain frames](terrain-frames.json) | Connected tile and wall frames, surface materials, furniture drawing offsets and minecart frames |
| [Walls](walls.tsv) | WallID and housing flag from Main.wallHouse |
| [Mechanisms](mechanisms.tsv) | Trap directions, timers, wire junctions and cooldowns |
| [Statues](statues.tsv) | Statue effects, possible targets and cooldowns |
| [Minecart tracks](tracks.tsv) | Route IDs, connections, ends and booster directions |
| [Asset frames](asset-frames.tsv) | Representative rectangles and known vertical frame layouts in PNG pixels |
| [Asset links](asset-links.tsv) | Shared names for mount layers, NPC variants, boss icons and additional equipment parts |
| [Asset groups](asset-groups.tsv) | English and Simplified Chinese search labels for texture families and individual assets |

Equipment, foods, enemies and bosses are filtered views. They share IDs with their parent tables.
The equipment table also lists accessory texture slots. A value of `-1` means the item does not use that slot.
For example, Hive Pack uses `Images/Item_3333` for the icon and `Images/Acc_Back_9` for the worn texture (`backSlot = 9`).
Power Glove uses both `handOnSlot` and `handOffSlot`.

Asset search uses the tables above to match item names to worn textures, placed tiles and walls, and related projectiles.
Several names can refer to one sheet. The resource key identifies the file. A category and number can identify an unnamed texture.
Asset groups and asset links are maintained separately. The exporter builds asset frames from the installed Terraria and tModLoader textures.

`frameCount` gives the number of cells. `frameWidth` and `frameHeight` give the sampled size. `strideY` is the distance between row starts. Blank layout fields mean that only the representative rectangle is available.
`animationFrameCount` and `projFrames` record the item and projectile frame counts. The manifest records `hairCount` for the loader. The installed textures can include more styles.
When upgrading tModLoader, check the links against Mount, TownNPCProfiles, NPC.GetBossHeadTextureIndex and ArmorIDs.

Item width and height are gameplay dimensions. They can differ from PNG dimensions.
Values are raw runtime fields. Durations such as buffTime use ticks, with 60 ticks per second.
The pickup flag is ItemID.Sets.IsAPickup. For example, Heart (58) heals on pickup and does not enter the inventory.
A false pickup flag alone does not guarantee that a player can collect an item.
The `deprecated` column in items, equipment and foods comes from `ItemID.Sets.Deprecated`.
The game clears deprecated items during initialization, even if `food` is true.
For example, use Apple Pie (4011) instead of the deprecated Apple Pie Slice (4010).

## Terrain framing

Use [terrain-frames.json](terrain-frames.json) for the
vanilla connection patterns in this tModLoader build.

| Field | Contents |
|---|---|
| `tiles` | TileID to framing pattern |
| `walls` | WallID to framing pattern |
| `patterns` | Neighbor combinations and frame variants |
| `soils` | Surface TileID to base material TileID |
| `truncatesWalls` | Tiles that count as neighboring walls |

Example — look up the frame pattern for a Crystal Block.

```js
import { readFileSync } from "node:fs";

const data = JSON.parse(
  readFileSync("docs/game-data/terrain-frames.json", "utf8")
);
const pattern = data.patterns[data.tiles[385]];
console.log(pattern.width, pattern.height);
```

Example — find the base material of Green Moss.

```js
console.log(data.soils[179]); // 1, Stone
```

Use the [tile guide](../../.pi/skills/tile/SKILL.md#terrain-framing)
for new tiles and walls.
Use `preview_2d_asset` with `layoutKey` to preview
a PNG that follows a vanilla layout.

## Reading furniture placement data

Match an item's `createTile` to the ID in `tiles.tsv`. Use the tile key with the
`Terraria/` prefix. Select the item's `placeStyle` and the desired direction.
For example, read the first cell of a right-facing wooden chair from the workspace root.

```js
import { readFileSync } from "node:fs";
const objects = JSON.parse(readFileSync("docs/game-data/tile-objects.json", "utf8"));
const chair = objects["Terraria/Chairs"].styles.find(
  s => s.style === 0 && s.direction === "PlaceRight"
);
const [frameX, frameY] = chair.frames[0][0];
```

### Placement fields

| Field | Meaning |
|---|---|
| `id` | Tile type ID. |
| `frameImportant` | The tile uses saved frame coordinates. |
| `style` | Base style selected by the placing item. |
| `alternate` | Alternative placement configuration for a style. |
| `random` | Random offset added to the placement style. |
| `width`, `height` | Object dimensions in tiles. |
| `coordinateWidth` | Width of each cell in pixels. |
| `coordinateHeights` | Height of each row in pixels, from top to bottom. |
| `coordinatePadding` | Gap between cells in pixels. |
| `origin` | Placement point relative to the top-left cell. |
| `direction` | Placement direction. |
| `frames` | Saved frame coordinates for each cell. Terraria can use different texture coordinates when drawing. |
| `anchorTop` | Required support above the object. |
| `anchorBottom` | Required support below the object. |
| `anchorLeft` | Required support on the left. |
| `anchorRight` | Required support on the right. |
| `anchorWall` | Requires a background wall. |
| `waterPlacement` | Placement rules in water. |
| `lavaPlacement` | Placement rules in lava. |

Read `frames[row][column]` as `[frameX, frameY]`.

For an anchor, `type` identifies the allowed support.
`start` and `width` describe the span along the edge.

Example: `Terraria/Painting4X3` has one base style
with nine random offsets, from 0 through 8.
Each offset selects a different region of the texture.

The table includes registered TileObjectData, style zero and styles from placement
items. Open doors use closed-door item styles. Closed doors use the first of the
equivalent wood grain frames. Some objects use custom placement code or require
separate chest, sign or tile entity records. Use `tiles.tsv` for ordinary blocks.

For vanilla furniture, the optional `record` field identifies extra world data
at the top-left cell. It applies to all styles of the tile.

| `record.kind` | JS array | Stored information |
| --- | --- | --- |
| `Chest` | `world.wld.chests.chests` | Storage for chests and dressers, including 40 slots. Empty slots use `null`. |
| `Sign` | `world.wld.signs.signs` | Text. The game can create a blank record when needed. |
| `TileEntity` | `world.wld.tileEntities.entities` | Use `record.type` for the entity type and `record.name` to look up its game class. |

A tile ID, an entity type and an entity instance ID are different values.
Mod items and custom entities can also have data in `.twld`.

## Mechanisms and wiring

Use `createTile` and `placeStyle` in [items.tsv](items.tsv) to find a vanilla device.
Use [tile-objects.json](tile-objects.json) for placement, supports and records.

For repeated signals, check the timer intervals in
[mechanisms.tsv](mechanisms.tsv).
Check the connected device's cooldown separately.

| Table | How to read it |
|---|---|
| [mechanisms.tsv](mechanisms.tsv) | Match `tileId`, `style` and `variant`. The frame values identify the first cell. A timer's interval and a device's cooldown are in ticks. |
| [statues.tsv](statues.tsv) | Match the statue style. A vertical bar separates possible targets. Nearby items or NPCs can prevent a spawn. |
| [tracks.tsv](tracks.tsv) | Match `frame` to the route. Left and right connect to the row above, the same row or the row below. `None` means no connection. |

There are 60 ticks per second. Blank fields have no listed value.
A Heart Statue uses style 37 and can produce a Heart every 600 ticks.
The statue table covers spawn and teleport effects.
Use the layout for Inlet Pump (142) or Outlet Pump (143) from `tile-objects.json`.
Both occupy 2 × 2 tiles. A platform can support the pump and let liquid pass.

Use [walls.tsv](walls.tsv) for vanilla housing flags.
A false flag alone does not guarantee a spawn.

Mods can add devices and change vanilla behavior.
For a new device, check its code and the [mod export](../../tools/world/README.md#export-furniture-from-the-current-mod).
Use the [Game Inspector](../../.pi/skills/game-inspector/SKILL.md) for missing game behavior.

Example: find the wire hook for a new tile.

`inspect_game_api`

```json
{"action":"search","target":"ModTile.HitWire"}
```

Example — check how much liquid a pump can transfer
when the outlet is partly full.

`inspect_game_api`

```json
{
  "action": "decompile",
  "target": "Terraria.Wiring",
  "member": "XferWater"
}
```

For natural spawns, check `NPC.SpawnNPC`. For track switches, check `Minecart.FlipSwitchTrack`.

## Reading recipes

The recipe id is the registration index in this snapshot. The output column is the ItemID. Multiple recipes can produce the same item.
The ingredient format is `ID:key*quantity`. A vertical bar separates entries. Stations use TileID.
Conditions list localization keys. They do not encode arbitrary runtime predicates or item consumption callbacks.

For example, the Torch recipe uses Gel and Wood. Its Wood group allows substitutes listed in the recipe group table.
Group members are alternatives to the matching ingredient. They are not extra costs.
A registered recipe alone does not prove that players can obtain its ingredients.

Example queries from the repository root

```sh
rg -i 'SwiftnessPotion|Fake_Chest' docs/game-data/recipes.tsv
rg -w 'Heart|LifeCrystal' docs/game-data/items.tsv
rg -w 'Wood' docs/game-data/recipe-groups.tsv
```

## Refresh after a loader update

Players can use the tables included in the workspace without running the exporter.
Maintainers refresh the tables with Node.js 24 or later and the .NET runtime included with tModLoader.
Use the configured Terraria installation or a Terraria directory next to tModLoader.
The exporter builds a temporary observer, starts a dedicated server in an isolated copy and records the tables after recipe registration.
Review the trap, timer and statue rules in `Wiring` when the loader changes.
Export routes and static drawing data from the same tModLoader build.

Review `scripts/map-legend.tsv` against the new build's map legend when upgrading. The dedicated server skips map atlas construction, so this file maps tile keys to language resources.
Use `scripts/name-overrides.tsv` for ambiguous tiles, placement tools and exceptions. The exporter reports unresolved names before writing tables.
After a change, rebuild the viewer with `node scripts/build-world-viewer.mjs <build-tools-prefix>` using esbuild 0.25.12.

The exporter replaces the current snapshot. Git history keeps older revisions.
The check command regenerates the snapshot in a temporary directory and reports any differences without writing to docs.

```sh
node scripts/export-game-tables.mjs "<tModLoader directory>" --check
node scripts/export-game-tables.mjs "<tModLoader directory>"
node --test scripts/test-game-tables.mjs
```

The manifest records SHA-256 hashes of UTF-8 table contents with LF line endings.

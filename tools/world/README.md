# Generate and select tModLoader worlds

Run commands from the repository root using Node.js from Pi Desktop. Follow [setup-workspace](../../.pi/skills/setup-workspace/SKILL.md) for the recorded tModLoader installation and runtime checks. Use an existing bound directory under `your_mods/`.

```sh
node tools/world/generate.ts your_mods/river_world --size medium --difficulty classic --evil random --seed 123 --name "River World"
```

The CLI runs tModLoader's world generator in an isolated save directory. A world with standard generation can use a project directory without C# source. Add `--mod` to load the bound project's current validated package. Run `validate_mod` before `--mod` and again after any source or loader change.

| Option | Values |
|---|---|
| `--size` | `small` (default), `medium`, `large` |
| `--difficulty` | `classic` (default), `expert`, `master`, `journey` |
| `--evil` | `random` (default), `corruption`, `crimson` |
| `--name` | World display name. Defaults to `World`. Up to 27 UTF-16 units. |
| `--seed` | Numeric or text seed. Defaults to a random numeric seed. Up to 39 UTF-16 units. |
| `--count` | Number of candidates from one to ten. Defaults to one. Omit `--seed` for a batch of distinct random seeds. |
| `--mod` | Load the verified package from the bound project. |

Use a separate command for each explicit seed. A batch generates worlds sequentially and reports each completed candidate. Generation time varies with size and loaded code. Run one candidate per Bash call for interactive comparisons. The Bash tool accepts an optional timeout in seconds and has no default timeout. Allow time for the probe build and the native generation limit of 600 seconds per candidate.

## Candidate evidence

Each success prints the candidate ID, seed and evidence paths. Open the candidate directory under `.preview/candidates/` to examine its files.

| File | Contents |
|---|---|
| `world.wld`, `world.twld` | The saved world and its tModLoader sidecar. |
| `snapshot.json` | The reported seed, size, dimensions, difficulty, spawn, flags, tile counts and chest contents. Includes loader versions, save checksums and the validated package identity when loaded. |
| `survey.json` | Surface height by column, surface biome estimates and surveyed water bodies. |
| `map.png` | Whole-world preview rendered from generated tiles. |
| `spawn.png` | Tile preview near the spawn point when available. |

### Read the survey and maps

Tile coordinates start at zero and grow right and down. The bounds include both endpoints.

| Field | Meaning |
|---|---|
| `width`, `height`, `spawn`, `worldSurfaceY`, `rockLayerY` | World dimensions, spawn coordinates and layer heights in tiles. |
| `surfaceProfile[x]` | Estimated supported ground height at column `x`, or `null` where the scan finds none. |
| `surfaceBiomes` | Estimated surface ranges with `biome`, `minX`, `maxX` and counts in `tileEvidence`. These estimates describe sampled tiles. Check gameplay separately for biome activation. |
| `preview`, `spawnPreview` | PNG `width`, `height` and `tilesPerPixel`. `spawnPreview` also records `originX` and `originY` for the top left. |

The yellow diamond marks spawn. Cyan marks the accepted exposed waterline. Use `map.png` for positions across the world and `spawn.png` for the nearby terrain at one tile per pixel. Survey values describe the moment of capture. Liquid can settle after a reload and change the measurements.

Each entry in `waterBodies` describes one connected body with a visible surface opening. An `ocean` reaches a world edge within the game's ocean zone. The survey labels other qualifying bodies `lake`. Both need a contiguous exposed waterline at least eight tiles wide, with at most three tiles of elevation change. At least one column beneath the waterline must be four tiles deep. The water beneath that line must total at least 80 full-tile equivalents.

| Water field | Meaning |
|---|---|
| `kind`, `bounds`, `center` | Lake or ocean, inclusive extent and liquid-weighted center. |
| `areaTiles`, `volumeTiles` | Number of connected cells with water and estimated volume in full-tile equivalents. |
| `openSurfaceWidthTiles`, `surfaceY`, `maxDepthTiles` | Width of the widest exposed run, height at its middle and deepest column below the run. |
| `distanceToSpawnTiles`, `horizontalDistanceToSpawnTiles` | Straight-line and horizontal distances from spawn to the nearest water in the body. |

If generation fails, read the reported error before retrying. Use the completed candidates from successful commands or earlier in the same batch. If a shell kills the process, a directory with a `.pending-` prefix may remain. It has no selectable candidate ID.

### Measure a custom condition

Start with the survey, snapshot and PNGs. Use a tile query if those files lack the detail you need.

Choose the reader for your input.

| Input | Reader | Data |
|---|---|---|
| Candidate directory or `.wld` file | `loadWorld` from `world.mjs` | Vanilla world data |
| `project.world.json` | `open` from `edit.mjs` | Working `.wld` and `.twld` data |

Use `inspect-area.mjs` to inspect a rectangle.
In scripts, use `readAreaSource` to include mod tiles and walls
from `world.twld` when available.

Run an example from the repository root. Replace `CANDIDATE_ID` with the actual ID. Each command accepts either the candidate directory or a `.wld` file.

```sh
node tools/world/examples/find-tree.mjs "your_mods/river_world/.preview/candidates/CANDIDATE_ID"
node tools/world/examples/find-cave.mjs "your_mods/river_world/.preview/candidates/CANDIDATE_ID" 8 5
node tools/world/examples/find-biome.mjs "your_mods/river_world/.preview/candidates/CANDIDATE_ID" SnowBlock IceBlock
node tools/world/examples/inspect-area.mjs "your_mods/river_world/.preview/candidates/CANDIDATE_ID" 2000 100 32 16
```

| Example | Evidence |
|---|---|
| [find-tree.mjs](examples/find-tree.mjs) | Matches vertical runs of the given tile types through the surface layer. Defaults to `Trees` and `PalmTree`. Returns run bounds ordered by distance from spawn to the bottom tile. Use `LivingWood` to look for living-tree material. Adjacent runs can belong to the same tree or structure. |
| [find-cave.mjs](examples/find-cave.mjs) | Checks every dry, empty rectangle of the requested size from the surface to the rock layer. Returns top-left rectangle coordinates ordered by center distance from spawn. Results can overlap or lie in open air. Use the map and local ground profile to investigate the cave and its entrance. |
| [find-biome.mjs](examples/find-biome.mjs) | Samples the named tiles in horizontal bands from the surface to the rock layer. Ranks bands by the fraction of sampled cells that match, including empty cells in the denominator. The result measures tile evidence. Biome activation requires a gameplay check. |
| [inspect-area.mjs](examples/inspect-area.mjs) | Counts blocks, walls, empty foreground cells and liquids in a rectangle. Includes mod tiles and walls when given a project manifest or a candidate directory that contains `world.twld`. A standalone `.wld` file supplies vanilla data only. Defaults to the spawn area. |

For a different condition, keep the analysis script in the bound project's `.preview/`.
If you copy an example there, change its reader import to `../../../tools/world/world.mjs`. You can also import its query function as shown below.
For example, save this code as `your_mods/river_world/.preview/compare-area.mjs`. Pass candidate directories to compare the same rectangle relative to each spawn.

```js
import {
  readAreaSource,
  inspectArea
} from "../../../tools/world/examples/inspect-area.mjs";

for (const candidateDir of process.argv.slice(2)) {
  const world = await readAreaSource(candidateDir);
  const area = inspectArea(world, { width: 24, height: 24, limit: 3 });
  console.log(JSON.stringify({
    path: candidateDir, seed: world.seed, ...area
  }));
}
```

Load each save once and read only the tiles needed for the check. In a candidate comparison, apply the same condition and report the candidate ID, tile bounds and measurements.
Use the map and survey to verify the location. Report which condition remains unverified if the available evidence is incomplete.
The world header's surface height is a global layer boundary. Use `surfaceProfile[x]` for the survey's local ground estimate. A `null` value means the scan found no supported ground.

`loadWorld(candidateDir)` exposes `width`, `height`, `spawn`, `surface`,
`rockLayer`, `chests`, `signs`, `npcs` and `tileEntities`.

For a selected world, see [Open the world](../../.pi/skills/world-edit/SKILL.md#open-the-world).

Use `tileIds`, `itemIds` and `wallIds` to resolve vanilla names from the [game tables](../../docs/game-data/).
Use `getTile(x, y)` with integer coordinates within the world. An absent `blockId` means an empty foreground cell. `blockId: 0` means Dirt.
For wet cells, `liquidType` identifies water (1), lava (2), honey (3) or shimmer (4). `inspect-area` sums the saved amount for each type.
Avoid printing `raw` or full tile arrays. Return bounded coordinates, counts and distances.

## Select the confirmed candidate

Use the candidate ID from the comparison. Substitute the confirmed ID in this example.

```sh
node tools/world/generate.ts your_mods/river_world --select 3c73a2c1-2b3e-4150-b26c-b91ef4931a96
```

Selection requires a complete candidate from the same project. It checks both save files against their recorded checksums and copies the exact pair into `original/` and `working/` under `worlds/<candidate-id>/`. Keep the original pair as the baseline. Use the working pair for future edits. `project.world.json` records both pairs, the original SHA-256 hashes, candidate ID, seed, world settings and the package dependency when present. Manifest paths are relative to the directory containing the manifest.

Select each confirmed candidate by ID. Each one has its own saves, map cache and editor link, even when names match. Selecting the same ID again leaves the saved world intact. Existing `world/project.world.json` links still work.

## View the selected world

`view_world` sends one chat preview with a maximum edge of 1024 pixels.
With `out`, the saved PNG retains map resolution or uses 16 pixels per tile in
texture mode. Texture exports scale down proportionally above 16,777,216 pixels.
The World PNG link points to the saved file. For example, a 192 by 88 tile crop
produces a 3072 by 1408 texture PNG and a 1024 by 469 chat preview.

Texture mode draws tracks and furniture from the saved frames.
For furniture from the current mod, it uses the registered cell
width, row heights, padding and drawing offset when available.

World generation and saving refresh these layouts.
The preview does not run custom draw hooks. The map shows vanilla terrain.

In pi-desktop, open `your_mods/<project>/worlds/<candidate-id>/project.world.json` from the workspace file tree or the link in chat. The World Editor opens a local, in-memory preview from a cache of the working world. Pan and zoom to explore the map, fit it to the view, center on spawn or inspect tile coordinates. Select a rectangle to send the agent a question about that area. The agent receives the question, the manifest path and the zero-based tile rectangle.

The editor shows mod tiles and walls as colors. Inspect a cell for full names.
Inspect a container to see its mod items by slot. At a display or custom entity's
top-left cell, check the displayed item or simple saved fields. These are saved
values. To check gameplay, load the world with its mod enabled.
The drawing tools still edit vanilla layers. Use a script for mod content. The manifest and both save pairs remain intact while viewing. Game installation is a separate task.

Selection prepares the map cache for `.wld` files up to 64 MiB. Larger worlds
remain playable without a preview. The cache reflects the working `.wld` and `.twld`.
If the files changed outside the app or the cache is missing, damaged or
from a version that only cached vanilla data, run this command with the actual manifest path and open the
manifest again. The command rebuilds the cache in place and preserves
unrelated files in `view/`.

```sh
node tools/world/view-cache.mjs your_mods/river_world/worlds/3c73a2c1-2b3e-4150-b26c-b91ef4931a96/project.world.json
```

### Inspect a selection

Pass the selected manifest and the rectangle from the message.
Use the top-left tile coordinates, width and height.

```sh
node tools/world/examples/inspect-area.mjs "your_mods/river_world/worlds/<id>/project.world.json" 2000 100 32 16
```

The manifest selects the working `.wld` and `.twld` pair.
A mod tile or wall takes priority on its own layer.
Each cell contributes once per layer. A mod block counts as occupied.
The counts use full mod names when `id` is null.
`distinctBlockIds` and `distinctWallIds` include these distinct names.
For a mod wall, `housing: null` means unknown.
The liquid totals come from `.wld`.

Area counts do not include chest contents.
Use `open(manifest)` and match the top-left coordinates in
`world.wld.chests.chests` and `world.twld.chests`.
Check each slot in both records. See [storage and displays](examples/store-mod-items.mjs).
For saved values, read the files without calling `save`.
Check gameplay separately.

## Export furniture from the current mod

After `validate_mod`, run this command only if you need the project's placement data.

```sh
node tools/world/export-objects.ts your_mods/studio
```

The command loads the validated package in an isolated tModLoader server.
It replaces `your_mods/studio/.preview/tile-objects.json` with the mod's own
tiles. Repeat when tile registrations, layouts or placing items change.
Use the full name across builds because numeric IDs can change.

The `styles` array uses the [vanilla layout](../../docs/game-data/INDEX.md#reading-furniture-placement-data).
It includes style zero and styles from the mod's placing items. A block without
TileObjectData has an empty array. Each entry also lists the mod's placing
items and their styles in `items`.

```js
import { readFileSync } from "node:fs";
const read = path => JSON.parse(readFileSync(path, "utf8"));
const objects = {
  ...read("docs/game-data/tile-objects.json"),
  ...read("your_mods/studio/.preview/tile-objects.json")
};
const seat = objects["Studio/Seat"];
const item = seat.items.find(i => i.name === "Studio/SeatItem");
const right = seat.styles.find(s => s.style === item.style && s.direction === "PlaceRight");
```

This export reads registration data. It does not place tiles or change a world.

## Edit a selected world

### Edit and save in the map editor

Use **Brush** to paint a stroke, **Fill area** to drag a rectangle or fill the current selection, and **Eraser** to clear the active layer. Choose a block, wall, or liquid layer in the tool panel. Search the material swatches by English or Chinese name, internal key, or exact numeric ID. **Pick material** samples the active layer and switches to Brush. With the map focused, press Ctrl or Command + Z to undo, and Ctrl or Command + Shift + Z or Y to redo. Use the arrow keys to pan, + and − to zoom, Home to center on spawn, F to fit the map, and Esc to clear a selection.

Each operation changes the selected layer in the vanilla `.wld`, including at world edges. Foreground edits change the tile and its associated frame and block flags. Wall edits change the wall and its associated paint and coatings. Liquid edits change the liquid type and amount, including in cells with a foreground tile. Wire flags stay intact. The palette includes framed vanilla tile IDs. Painting a new framed tile writes one tile cell with the default frame offsets. A complete multi-cell object requires its matching frames and any chest, sign, or tile entity records. Use the script API to edit those records together.

The editor carries the existing `.twld` sidecar into validation byte for byte. Mod tiles and walls in the sidecar can cover vanilla changes at the same coordinates when the game loads the pair. Use the script API to edit sidecar data.

In a writable editor, choose **Save** to apply the preview to the working world. Wait for tModLoader verification and the map reload. The editor stages the operations in `changes-<changeId>.json` beside the manifest and uses the manifest revision to prevent overwriting a newer world. It confirms the save by reading the matching `lastEditorChangeId` from the updated manifest.

If tModLoader rejects the staged pair, the working files stay intact and the draft remains open for adjustment or undo.

If the preview has pending edits, **Send to Agent** saves the world before sending the message. If the world changes on disk, the editor keeps the current preview visible and blocks Save and Send to Agent. Use the reload action to discard the preview and open the current world. You can also undo the preview edits or close the editor tab to discard them.

The swatch catalog combines the checked-in game tables with TEdit Web renderer colors. The worker supplies the editable IDs for the loaded world. Rebuild the catalog from the repository root with `node scripts/build-world-materials.mjs` and check it with `node scripts/build-world-materials.mjs --check`.

### Apply persistent edits from a script

Import `open` and `save` from `tools/world/edit.mjs`. Pass the selected world's
`project.world.json` path to `open`. The result contains `wld`, the vanilla
world data, and `twld`, the tModLoader sidecar data.

Save this example as `your_mods/river_world/.preview/edit-area.mjs`. Run it from
the workspace root with the manifest path and an inspected tile coordinate.
The script replaces Dirt with Stone at that coordinate.

```js
import { open, save } from "../../../tools/world/edit.mjs";

const [manifest, x, y] = process.argv.slice(2);
const world = await open(manifest);
const tiles = world.wld.worldTiles.tiles;
const tile = tiles.getTile(Number(x), Number(y));

if (tile.blockId === 0) {
  tiles.setTile(Number(x), Number(y), { ...tile, blockId: 1 });
  await save(world);
}
```

| Data | Contents |
|---|---|
| `world.wld.header` | World name, seed, dimensions, spawn, layers and flags. |
| `world.wld.worldTiles.tiles` | Vanilla tile grid with zero-based coordinates, increasing right and down. |
| `world.wld.chests.chests`, `world.wld.signs.signs` | Vanilla chest inventories and signs at their saved tile coordinates. |
| `world.wld.NPCs`, `world.wld.tileEntities.entities` | Vanilla NPCs and tile entity records. |
| `world.twld` | Typed tModLoader records, including mod tile and wall data, chest contents, entities and per-mod world data when present. |

`tiles.getTile(x, y)` returns a copy. `tiles.setTile(x, y, tile)` replaces the
whole cell. Keep the fields that should survive.

#### Tile fields

| Fields | Meaning |
|---|---|
| `blockId`, `wallId` | Foreground tile and background wall IDs. Omit `blockId` for air. `blockId: 0` is Dirt. Omit `wallId` or use `0` for no wall. Use the [tile and wall tables](../../docs/game-data/INDEX.md) for vanilla IDs. |
| `blockColor`, `wallColor` | Paint IDs for the block and wall. Omit or use `0` to clear paint on the layer. Keep paint only with a block or wall on that layer. |
| `liquidType`, `liquidAmount` | The world file uses water `1`, lava `2`, honey `3` and shimmer `4`. These values differ from runtime liquid IDs. Use `1`–`255` for the amount. Remove both fields or set both to `0` to drain a cell. |
| `slope` | Saved block shape code from `0` to `5`. Omit or use `0` for a full block. Copy the code from a matching tile when reproducing a shape. |
| `frameX`, `frameY` | For furniture, copy each cell from the selected layout. For Minecart Track (314), use route IDs from [tracks.tsv](../../docs/game-data/tracks.tsv). `frameX` is the main route. `frameY` is the alternate route or `-1` for none. |
| `wireRed`, `wireBlue`, `wireGreen`, `wireYellow` | Boolean wire flags. |
| `actuator`, `actuated` | Boolean flags for an actuator and an actuated block. |
| `invisibleBlock`, `invisibleWall`, `fullBrightBlock`, `fullBrightWall` | Boolean coating flags for their respective layers. |

A cell can look empty in `.wld` while `.twld` places a mod tile or wall there.
Use `world.modTiles` and `world.modWalls` for those layers. Both are JS maps
keyed by zero-based `"x,y"` coordinates. Read a cell with `get`, replace it
with `set`, or remove it with `delete`. A removed layer can reveal a vanilla
cell underneath. Changes to either map leave the other layers intact.

For example, place the right-facing seat from the [mod export](#export-furniture-from-the-current-mod)
at a prepared location. Here `right` is the selected style and `x,y` is the top-left cell.

```js
const world = await open(manifest, { mod: true });
right.frames.forEach((row, dy) => row.forEach(([frameX, frameY], dx) => {
  world.modTiles.set(`${x + dx},${y + dy}`, { name: "Studio/Seat", frameX, frameY });
}));
world.modWalls.set(`${x},${y}`, { name: "Studio/Panel", color: 6 });
await save(world);
```

Use full names even after a rebuild. For framed tiles supply both frame offsets,
including zero. Plain blocks and walls need only the name. Color defaults to zero.
The maps decode the current tModLoader tile and wall streams on first access.
Use either the maps or the raw `twld.tiles` streams for a given layer in one edit.
Saving writes new mappings as needed and preserves other mods' records.
The isolated save check loads the bound mod. It cannot verify another mod's
behavior without that mod enabled.

Chest items, entities and mod-specific data can span the two files. Keep
multi-tile objects and associated records consistent when editing them.
The sidecar writer preserves decoded NBT types. Edit existing values directly.
Use `tag` to attach types to a new compound or to new fields on an existing one.
It returns the same object. For a script in the project's `.preview/` directory:

```js
import { tag } from "../../../tools/world/twld.mjs";

const item = tag({ slot: 2, mod: "MyMod", name: "StarBlade" }, { slot: "short" });
const entity = tag({
  mod: "MyMod", name: "BatteryEntity", X: 120, Y: 50,
  data: { energy: 500, enabled: true }
}, { X: "short", Y: "short" });
```

Whole numbers default to Int32, fractions to Double and BigInt to Long.
Booleans use byte values 1 and 0. Use explicit hints such as `{ rate: "float" }`
to match the mod's C# storage types. Lists use the first element's type.
An empty list defaults to compounds. Use `{ history: ["int"] }` to start an
empty integer list. Use `tag` on each compound you append to an existing list.

Keep the vanilla container or display at its origin. Mod inventory records use
lowercase `x, y` and zero-based `slot`. Entity records use uppercase `X, Y`.
For an existing position, update that record and preserve unrelated slots.
A vanilla display keeps its vanilla entity in `.wld`. Its `.twld` record uses
`mod: "Terraria"` with the entity class name, and `data.item` identifies the
mod item. Remove the matching overlay when clearing the displayed item.

`save(world)` takes the object returned by `open`. It stages the edited pair,
checks that tModLoader can load it, then publishes both working files and
refreshes the map cache when supported. Other files and folders in `working/`
stay in place. It records the working hashes in the manifest and retains the
original pair. The result includes reload verification, timings and working
hashes. Make more edits on the same object and call `save(world)` again after
the previous save finishes. Each save checks the revision published by the
preceding save. If the manifest or working files change elsewhere, open the
current manifest again before editing. For read-only inspection, call `open`
on its own.

The workspace's recorded tModLoader installation is used at save time. Pass
`{ tmlDir }` to `open` to select a specific installation. For a world with a
target mod, saving uses the project's current verified package with the
same internal name. Run `validate_mod` again after a source or loader change. A
newly validated build of that mod can have a different package hash or mod
version. The loader version recorded by a previous generation or save is
historical. Compatibility is checked against the loader and package used for
the current save. Pass `{ artifact }` to `open` to supply a `.tmod` with the
same internal name explicitly.

To associate a previously untargeted world with the project's verified mod,
pass `{ mod: true }` to `open` and save the world. You can combine this option
with `artifact` to supply the package explicitly. After successful reload
verification, the working sidecar lists the mod and the manifest records its
internal name, mod version and package hash. Check that the saved world meets
the requested change and refresh any open map editor.

A successful save can include furniture warnings in `result.verification.warnings`.
The script prints them with `WARN`. The editor sends one notification after saving.
Check the reported coordinates for missing or inconsistent records. The loader
check does not repair furniture or infer custom tile entity requirements.

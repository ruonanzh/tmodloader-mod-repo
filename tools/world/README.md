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
| [inspect-area.mjs](examples/inspect-area.mjs) | Counts the most common block and wall IDs plus empty cells and liquids in an exact rectangle. Pass its top-left coordinates and size, or omit both to inspect the spawn area. Liquid amounts range from 0 to 255 per cell. |

For a different condition, keep the analysis script in the bound project's `.preview/`.
If you copy an example there, change its reader import to `../../../tools/world/world.mjs`. You can also import its query function as shown below.
For example, save this code as `your_mods/river_world/.preview/compare-area.mjs`. Pass candidate directories to compare the same rectangle relative to each spawn.

```js
import { loadWorld } from "../../../tools/world/world.mjs";
import { inspectArea } from "../../../tools/world/examples/inspect-area.mjs";

for (const path of process.argv.slice(2)) {
  const world = await loadWorld(path);
  const area = inspectArea(world, { width: 24, height: 24, limit: 3 });
  console.log(JSON.stringify({ path, seed: world.seed, ...area }));
}
```

Load each save once and read only the tiles needed for the check. In a candidate comparison, apply the same condition and report the candidate ID, tile bounds and measurements.
Use the map and survey to verify the location. Report which condition remains unverified if the available evidence is incomplete.
The world header's surface height is a global layer boundary. Use `surfaceProfile[x]` for the survey's local ground estimate. A `null` value means the scan found no supported ground.

`loadWorld(path)` exposes `width`, `height`, `spawn`, `surface`, `rockLayer`, `chests`, `signs`, `npcs` and `tileEntities`.
Use `tileIds`, `itemIds` and `wallIds` to resolve vanilla names from the [game tables](../../docs/game-data/).
Use `getTile(x, y)` with integer coordinates within the world. An absent `blockId` means an empty foreground cell. `blockId: 0` means Dirt.
For wet cells, `liquidType` identifies water (1), lava (2), honey (3) or shimmer (4). `inspect-area` sums the saved amount for each type.
The reader leaves both save files intact. It reads the vanilla data in `.wld`. Modded tiles and items stored in `.twld` are outside this coverage.
An empty result describes the scanned vanilla data and the specified condition. Use a matching runtime capture if the condition depends on modded data.
Avoid printing `raw` or full tile arrays. Return bounded coordinates, counts and distances.

## Select the confirmed candidate

Use the candidate ID from the comparison. Substitute the confirmed ID in this example.

```sh
node tools/world/generate.ts your_mods/river_world --select 3c73a2c1-2b3e-4150-b26c-b91ef4931a96
```

Selection requires a complete candidate from the same project. It checks both save files against their recorded checksums and copies the exact pair into `world/original/` and `world/working/`. Keep the original pair as the baseline. Use the working pair for future edits. `world/project.world.json` records both pairs, the original SHA-256 hashes, candidate ID, seed, world settings and the package dependency when present. Manifest paths are relative to `world/`.

An existing `world/` directory blocks selection, including a repeat of the same ID. The command returns the manifest path after both pairs are present.

## View the selected world

In pi-desktop, open `your_mods/<project>/world/project.world.json` from the workspace file tree or the link in chat. The World Editor opens a local, in-memory preview from a cached copy of the working `.wld`. Pan and zoom to explore the map, fit it to the view, center on spawn or inspect tile coordinates. Select a rectangle to send the agent a question about that area. The agent receives the question, the manifest path and the zero-based tile rectangle.

The map covers vanilla `.wld` data. Inspecting or editing modded data in the `.twld` sidecar requires the matching native tModLoader runtime. The manifest and both save pairs remain intact while viewing. Game installation is a separate task.

Selection prepares the map cache for `.wld` files up to 64 MiB. Larger worlds remain playable without a preview. The cache is a snapshot. After changing a working save outside the app, move the old `world/view/` directory aside and rebuild the cache. For a previously selected world that lacks a cache, run this command with the actual project directory and open the manifest again.

```sh
node tools/world/view-cache.mjs your_mods/river_world
```

### Inspect a selection

Open the manifest named in the player's message and resolve its `working.wld` path relative to the manifest directory. Use that `.wld` for inspection. For tile counts, pass the top left and size of the selection to `inspect-area.mjs`. Substitute the path and tile values from the current request.

```sh
node tools/world/examples/inspect-area.mjs your_mods/river_world/world/working/world.wld 2000 100 32 16
```

For a chest question, load the save with `loadWorld` and filter `world.chests` by each chest's `position.x` and `position.y`. A match has `x <= position.x < x + width` and `y <= position.y < y + height`. If one chest matches, read its non-null `items` entries. Each entry has an `id`, `stack` and `prefix`. Use `world.itemIds` to resolve a vanilla item ID to a name and report its stack count. If several chests match, give their coordinates. Include the entire chest in the selection to cover its saved location.

Inspection leaves both save pairs intact. Use a matching runtime capture to verify modded details stored in `.twld`, or report them as unverified.

## Edit a selected world

### Edit and save in the map editor

Use **Brush** to paint a stroke, **Fill area** to drag a rectangle or fill the current selection, and **Eraser** to clear the active layer. Choose a block, wall, or liquid layer in the tool panel. Search the material swatches by English or Chinese name, internal key, or exact numeric ID. **Pick material** samples the active layer and switches to Brush. With the map focused, press Ctrl or Command + Z to undo, and Ctrl or Command + Shift + Z or Y to redo. Use the arrow keys to pan, + and − to zoom, Home to center on spawn, F to fit the map, and Esc to clear a selection.

In a writable editor, choose **Save** to apply the preview to the working world. Wait for the native save and map reload to finish. The editor stages the operations in `world/changes-<changeId>.json` and uses the manifest revision to prevent overwriting a newer world. It confirms the save by reading the matching `lastEditorChangeId` from the updated manifest.

If the preview has pending edits, **Send to Agent** saves the world before sending the message. If the world changes on disk, the editor keeps the current preview visible and blocks Save and Send to Agent. Use the reload action to discard the preview and open the current world. You can also undo the preview edits or close the editor tab to discard them.

The swatch catalog combines the checked-in game tables with TEdit Web renderer colors. The worker supplies the editable IDs for the loaded world. Rebuild the catalog from the repository root with `node scripts/build-world-materials.mjs` and check it with `node scripts/build-world-materials.mjs --check`.

### Apply persistent edits from a script

Import `openWorld` from a script in the bound project's `.preview/` directory and pass that project's `world/project.world.json`. The returned editor exposes the working world's name, seed, dimensions, spawn, layer heights, saved objects and vanilla ID catalogs. `getTile(x, y)` reads the current draft, including changes made earlier in the script.

For example, save this script as `your_mods/river_world/.preview/edit-area.mjs`. Pass the manifest path and the top left of an inspected three-by-two area to replace editable Dirt with Stone.

```js
import { openWorld } from "../../../tools/world/edit.mjs";

const [manifestPath, left, top] = process.argv.slice(2);
const world = await openWorld(manifestPath);
for (let x = Number(left); x < Number(left) + 3; x++) {
  for (let y = Number(top); y < Number(top) + 2; y++) {
    if (world.canEdit(x, y, "tile") && world.getTile(x, y).blockId === world.tileIds.Dirt) {
      world.setTile(x, y, { blockId: world.tileIds.Stone });
    }
  }
}
const result = await world.save();
console.log(JSON.stringify(result));
```

| Method | Behavior |
|---|---|
| `getTile(x, y)` | Read the current cell. Absent layers are omitted. |
| `setTile(x, y, patch)` | Change one or more of `blockId`, `wallId`, `liquidType` and `liquidAmount`. Omitted fields retain their current values. |
| `canEdit(x, y, layer)` | Check whether the source cell is protected on the `tile`, `wall` or `liquid` layer. |
| `fill(layer, idOrKey, x, y, width, height, amount?)` | Set a rectangle on one layer. A liquid fill defaults to `255` per cell. |
| `clear(layer, x, y, width, height)` | Clear a rectangle on one layer. |
| `save()` | Persist the final changes and verify the saved pair through tModLoader. |

Coordinates start at zero and grow right and down. Leave the outermost row and column untouched on each edge. Use positive integer rectangle sizes. `setTile` accepts vanilla numeric IDs and `null` to clear a layer. `blockId: 0` places Dirt. Tile and wall IDs and keys are listed in the [game tables](../../docs/game-data/).

Liquid types are water (`1`), lava (`2`), honey (`3`) and shimmer (`4`). Set both type and amount when adding liquid to a dry cell. Update either field independently when liquid is present. Amounts are integers from `1` to `255`. Set either liquid field to `null` to clear both. Liquid placement requires an open foreground cell in the final draft. For example, `{ blockId: null, liquidType: 1, liquidAmount: 255 }` replaces a foreground block with water in one patch.

For vanilla worlds, `canEdit` uses the viewer's protection rules. Worlds with a target mod load a native protection index before editing, so scripts can avoid touching modded content. Pass `{ nativeProtection: true }` to request the native index for a vanilla world. The protection query describes the source cell. Native validation also checks the requested material and the final combination of layers before saving.

Calls stage changes in memory. At save time, repeated changes to the same cell are combined and values restored to their starting state are skipped. A save with no final changes reports an error. The result includes edit counts, reload verification, timings and working save hashes. After a verified save, it replaces the working pair, refreshes the map cache for supported file sizes and records the new working hashes in the manifest. The original pair remains the baseline. Open the manifest again to start another batch.

By default, the editor uses the tModLoader installation recorded for the workspace. Pass `{ tmlDir }` as the second argument to use a specific installation. A world generated with a mod requires its matching validated package. To supply the package explicitly, pass `{ artifact }` with the path to the matching `.tmod` file.

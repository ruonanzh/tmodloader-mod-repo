# Generate and select tModLoader worlds

Run commands from the repository root with Node.js 24. Follow [setup-workspace](../../.pi/skills/setup-workspace/SKILL.md) for the recorded tModLoader installation and runtime checks. Use an existing bound directory under `your_mods/`.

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

## Select the confirmed candidate

Use the candidate ID from the comparison. Substitute the confirmed ID in this example.

```sh
node tools/world/generate.ts your_mods/river_world --select 3c73a2c1-2b3e-4150-b26c-b91ef4931a96
```

Selection requires a complete candidate from the same project. It checks both save files against their recorded checksums and copies the exact pair into `world/original/` and `world/working/`. Keep the original pair as the baseline. Use the working pair for future edits. `world/project.world.json` records both pairs, the original SHA-256 hashes, candidate ID, seed, world settings and the package dependency when present. Manifest paths are relative to `world/`.

An existing `world/` directory blocks selection, including a repeat of the same ID. The command returns the manifest path after both pairs are present. The workflow ends at this workspace handoff. Editor and game installation are outside this workflow.

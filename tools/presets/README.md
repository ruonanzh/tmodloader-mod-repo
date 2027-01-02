# Package tModLoader player and world presets

The packaging API builds and verifies one `.tmod` for an existing project under `your_mods/`. Save players with the [player editor](../player/README.md) and select worlds with the [world generator](../world/README.md) before packaging.

Run `validate_mod` to build the `.tmod` for preset-only and mixed projects. Run `install_mod` when the player requests installation. tModLoader runs the preset importer when it loads the enabled package.

| Project manifest | Files in the `.tmod` |
| --- | --- |
| `players/<id>/project.player.json` | `Presets/Players/<id>.plr` and `Presets/Players/<id>.tplr` |
| `worlds/<id>/project.world.json` | `Presets/Worlds/<id>.wld` and `Presets/Worlds/<id>.twld` |
| Legacy `world/project.world.json` | The same world paths under its candidate ID, or under `world` when the manifest has no candidate ID. |

Provide at least one complete working save pair. The build uses the current `working/` files, including saved editor changes. For a preset-only project, the builder creates a minimal C# mod in temporary source. A project with one `src/<InternalName>/` directory uses that source and reads `build.txt` when present. The compiled package must contain the expected preset paths and bytes. The builder adds `AutoPresetImport.cs` to the temporary source for both project types. Keep that filename available and outside your `buildIgnore` rules. Use a source build to compile the importer. A `buildIgnore` rule that excludes a preset resource causes the build to fail verification.

## In-game import

When the client loads the enabled mod, `PostSetupContent` copies each save pair into the local `Players` or `Worlds` folder. The filenames use `<Mod.Name>_<id>` before the extension, and the saves keep their original in-game display names. On reload or update, the importer skips a pair if either destination file already exists. Removing both destination files lets the next load recreate the pair. Uninstalling the mod leaves the local saves in place. Dedicated servers skip the import.

## Build from a repository-root script

Run the example from a script at the repository root. Pass the tModLoader installation directory as the first script argument. The example creates a fresh `root` for the build and its isolated loader save directory.

```js
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { buildPresetMod } from "./.pi/lib/presets.ts";

const root = join(await mkdtemp(join(tmpdir(), "tml-presets-")), "build");
const result = await buildPresetMod({
  projectDir: resolve("your_mods/example"),
  tmlDir: resolve(process.argv[2]),
  root,
});
console.log(result.artifact);
```

The result includes the package path, build log, internal mod name, loader version, sorted player and world IDs, and `presetsHash`, a digest of the packaged preset inputs. Pass `signal` to cancel a build.

## Verify with the real loader

Run the opt-in test from the repository root with the existing tModLoader installation. It creates its fixture projects and build outputs in a disposable directory.

```sh
TERRA_TEST_PRESET_TML_DIR="/path/to/tModLoader" node --test scripts/test-preset-live.mjs
```

```powershell
$env:TERRA_TEST_PRESET_TML_DIR = 'C:\path\to\tModLoader'
node --test scripts/test-preset-live.mjs
```

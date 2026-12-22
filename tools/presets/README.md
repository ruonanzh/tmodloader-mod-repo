# Package tModLoader player and world presets

The P2.5 packaging API builds and verifies one `.tmod` for an existing project under `your_mods/`. Save players with the [player editor](../player/README.md) and select worlds with the [world generator](../world/README.md) before packaging.

Call `buildPresetMod` directly. It creates a package without installing it or importing saves. The existing `validate_mod` and `install_mod` tools do not yet package presets.

| Project manifest | Files in the `.tmod` |
| --- | --- |
| `players/<id>/project.player.json` | `Presets/Players/<id>.plr` and `Presets/Players/<id>.tplr` |
| `worlds/<id>/project.world.json` | `Presets/Worlds/<id>.wld` and `Presets/Worlds/<id>.twld` |
| Legacy `world/project.world.json` | The same world paths under its candidate ID, or under `world` when the manifest has no candidate ID. |

Provide at least one complete working save pair. The build uses the current `working/` files, including saved editor changes. For a preset-only project, the builder creates a minimal C# mod in temporary source. A project with one `src/<InternalName>/` directory uses that source and its `build.txt`. The compiled package must contain the expected preset paths and bytes. A `buildIgnore` rule that excludes a preset causes the build to fail verification.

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

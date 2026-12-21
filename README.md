# tModLoader for pi-desktop

Create C# gameplay mods for tModLoader. Install both Terraria and tModLoader.
Terraria supplies the base assets. The installed tModLoader supplies the gameplay code and build tools.
Use the [recipe example](reference/example_mod/clay_recipe/src/EarthToClay/) and the [knowledge index](docs/INDEX.md).
Each project contains one source directory under `src/` and builds one `.tmod`.
Installation targets the stable branch's `tModLoader/Mods/` directory. Enable the mod in tModLoader.
Use the separate Terraria workspace for vanilla resource packs.

## Check the workspace

Players can inspect game code, read assets and build standard mods without installing a .NET SDK.
Run `try_set_game_dir` first. Run `check_game_paths` and then `check_runtime` with the same target.

| Target | What to check |
|---|---|
| `code` | Inspect the installed `tModLoader.dll` with [C# Game Inspector](.pi/skills/game-inspector/SKILL.md). |
| `tml` | Prepare a mod build. Check Terraria Content and the tModLoader installation. Use `validate_mod` to verify the build. |

If a check fails, follow the reported recovery steps. `install_runtime` checks existing dependencies without downloading an SDK.
Pi Desktop runs the precompiled inspector, C# diagnostics and XNB reader. The native `-build` command uses tModLoader's own runtime.

## Maintainer checks

Run `node scripts/run-tests.mjs` with Node 24 and Bun for offline checks.
Run `node ../pi-desktop/node_modules/typescript/bin/tsc -p scripts/tsconfig.json` with the adjacent product dependencies.
For standalone helper tests, supply the current Pi Desktop paths. `PI_DESKTOP_DOTNET` points to the .NET 10 executable and `PI_DESKTOP_CSC` points to Roslyn's `csc.dll`.
Keep these absolute paths out of workspace state. Check the runtime with `--list-runtimes` and the compiler with `csc.dll -version`.
Rebuild the two fixed helpers with `node scripts/build-desktop-helpers.mjs` and the .NET 9 SDK on a maintainer machine. Set `TML_DIAGNOSTIC_DIR` to the loader directory. Commit the updated files under both `dist` directories together.
Use the [C# Game Inspector integration guide](https://github.com/ruonanzh/csharp-game-inspector/blob/main/INTEGRATION.md) to sync the shared inspector. The first dump replaces this workspace’s previous local decompilation cache.
For local integration tests set TERRARIA_ASSET_LIVE=1 and TML_DIAGNOSTIC_DIR to the loader directory.
Generate the twelve original cases with `node scripts/acceptance/validate-cases.mjs <loader> --generate <scratch>` after running the offline checks.
Set TML_DIAGNOSTIC_CASES to the resulting fixtures directory before rerunning the suite.

Game checks use isolated copies. Keep all game files, credentials, caches and saves local.

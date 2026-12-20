# tModLoader for pi-desktop

Create C# gameplay mods for tModLoader. Install both Terraria and tModLoader.
Terraria supplies the base assets. The installed tModLoader supplies the gameplay code and build tools.
Use the [recipe example](reference/example_mod/clay_recipe/src/EarthToClay/) and the [knowledge index](docs/INDEX.md).
Each project contains one source directory under `src/` and builds one `.tmod`.
Installation targets the stable branch's `tModLoader/Mods/` directory. Enable the mod in tModLoader.
Use the separate Terraria workspace for vanilla resource packs.

Run `node scripts/run-tests.mjs` with Node 24 and Bun for offline checks.
Run `node ../pi-desktop/node_modules/typescript/bin/tsc -p scripts/tsconfig.json` with the adjacent product dependencies.
The inspection and asset helpers need a .NET 8 runtime and a compatible SDK. C# diagnostics also use the SDK.
For local integration tests set TERRARIA_ASSET_LIVE=1 and TML_DIAGNOSTIC_DIR to the loader directory.
Generate the twelve original cases with `node scripts/acceptance/validate-cases.mjs <loader> --generate <scratch>` after running the offline checks.
Set TML_DIAGNOSTIC_CASES to the resulting fixtures directory before rerunning the suite.

Game checks use isolated copies. Keep all game files, credentials, caches and saves local.

# Terraria world reader

`index.mjs` bundles the read path from TEdit's `terraria-world-file-ts` at
[`c59e20816cadc960c664dfe711e25af5dff74410`](https://github.com/TEdit/terraria-world-file-ts/tree/c59e20816cadc960c664dfe711e25af5dff74410).
Lukáš Džubák (`cokolele`) wrote the original parser. BinaryConstruct maintains the
TEdit fork and added support for more recent world versions. The pinned
[`package.json`](https://github.com/TEdit/terraria-world-file-ts/blob/c59e20816cadc960c664dfe711e25af5dff74410/package.json)
declares MIT. The checkout has no license file, so this directory carries the MIT
text and attributes the upstream contributors in [LICENSE](LICENSE).

The Node ESM module has one export, `FileReader`, and no runtime dependencies.
Call `await new FileReader().loadFile(loader, filename)` with a loader that
returns an `ArrayBuffer`, then call `reader.parse()`. The result includes
`world.worldTiles.tiles.getTile(x, y)`. An active tile can have `blockId: 0`.
The reader accepts desktop world file versions 194 through 329 and the stock
widths and heights supported by the upstream parser. It accepts bytes supplied
by the caller and does not open or write files.

`reader.patch` checks the version, section table, section boundaries, string and
array sizes, tile coordinates, and run lengths. It also removes the parser's
recovery switches that relax bounds checks. The build includes the section
readers and removes save methods and tile editing methods from the bundle.

## Rebuild

Run these commands from the repository root. Replace `PATH_TO_SCRATCH` with a
path outside the repository. Use Node.js 22 or later, Git, and npm. The clone
and npm install are only needed to rebuild the committed bundle.

```sh
git clone -c core.autocrlf=false https://github.com/TEdit/terraria-world-file-ts.git "PATH_TO_SCRATCH/upstream"
git -C "PATH_TO_SCRATCH/upstream" checkout --detach c59e20816cadc960c664dfe711e25af5dff74410
git -C "PATH_TO_SCRATCH/upstream" apply --ignore-space-change - < vendor/terraria-world-file/reader.patch
npm install --prefix "PATH_TO_SCRATCH/build-tools" --no-save --package-lock=false esbuild@0.25.12 typescript@5.9.3
node scripts/vendor-world-parser.mjs "PATH_TO_SCRATCH/upstream" "PATH_TO_SCRATCH/build-tools"
node --test scripts/test-world-parser.mjs
```

In PowerShell, replace the `git apply` command with this command using an
absolute patch path.

```powershell
git -C "PATH_TO_SCRATCH/upstream" apply --ignore-space-change (Resolve-Path vendor/terraria-world-file/reader.patch).Path
```

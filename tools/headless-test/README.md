# Test tModLoader mods without a window

Run headless tests only when the player explicitly requests or approves them.

Run `validate_mod` first. Use the same tModLoader installation and run the commands from the workspace root with Node.js from Pi Desktop. Run only trusted code. The runner uses disposable directories, but mod code can still access local files.

Each example uses the [muted game settings](../../reference/effect-tests/config.json).
The runner copies them into each disposable save directory before launch.
For a hidden client, merge these settings into the test copy of `config.json`.
Keep the current game release number and verify all three volumes in the game.

## Test gameplay effects

Copy a [reference script](../../reference/effect-tests/) to `your_mods/<project>/.preview/tests/` or write your own. Adapt the setup, internal names and expected results to the request. Keep test code out of `src/`. If only the test changed, run it again without rebuilding the target.

```sh
node tools/headless-test/run.ts your_mods/<project> effect
node tools/headless-test/run.ts your_mods/<project> effect <file>.cs
node tools/headless-test/run.ts your_mods/<project> effect <file>.cs --control
```

The runner compiles the selected files together and runs each file in a separate dedicated server process. The target must load without other mods. With `--control`, the script runs first without the target (`target == null`). Use this option for scripts that handle both cases.

In the `LabEffect` namespace, name the public class after the filename without hyphens and add `Test`. For example, `npc-debuff.cs` uses `NpcDebuffTest`. Implement one of these methods.

| Interface | Public method | When it runs |
| --- | --- | --- |
| `IEffectTest` | `object Run(Mod? target)` | In `PostSetupRecipes`, before a world opens |
| `IWorldTest` | `object Run(Mod? target, bool reloaded)` | In a new test world and after reopening it in a fresh process |

Return a non-null observation that serializes to JSON. Throw an exception when an expectation fails. Read `results.json` in the printed directory for the outcome of each script and phase. A failure sets a nonzero exit status. Compiler messages use the staged filename prefix `Test_`.

For example, [registration](../../reference/effect-tests/recipe/registration.cs) checks recipe data. [Crafting](../../reference/effect-tests/recipe/craft.cs) checks consumption and output. Direct callbacks do not simulate player input, rendering or network synchronization.

## Inspect generated worlds

An `IWorldTest` runs on an isolated small world. The runner simulates a connection to advance world updates. No player joins. Apply the change on the first run and check it again when `reloaded` is true. See [persistence](../../reference/effect-tests/world/persistence.cs).

With `--control`, the runner creates a separate world with the same seed without the target. It reloads only the modified world. See [terrain](../../reference/effect-tests/world/terrain.cs).

Each world script has its own `<file>.cs/worlds.json`. The snapshots capture the world before the script runs in each phase. Compare `control` with `modified` for generation and `modified` with `reload` for saved changes. The report includes spawn, layers, flags, tile counts and chest contents. Check exact positions and custom mod data in the script.

For a bundled preset, inspect the selected save directly. A newly generated world cannot verify that preset.

## Run regression tests

Run `node scripts/acceptance/tml.mjs <loader-directory> <existing-test-directory>` to check registration, remove and restore the recipe, then test world persistence. Run `node --test scripts/headless-runner.test.mjs scripts/test-effects.mjs` for offline checks.

## Credits

LabTick uses [HeadlessLink.cs](https://github.com/csyyywy/terraria-dev-skills/blob/59c857c24845d6f3f01a265df5d230a0d7a5bd00/terraria-headless-test/resources/bridge/HeadlessLink.cs) under the [MIT license](LabTick/HeadlessLink.LICENSE). This project developed the other probes and runners independently.

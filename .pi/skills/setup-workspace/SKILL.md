---
name: setup-workspace
description: Check the game paths and runtime required for the current tModLoader task.
---

# Get the workspace ready

Check only the prerequisites for the current task.

You can read workspace documentation, game tables and project
files offline. You can also inspect local PNGs, recolor them
and read existing world data without a game installation.

## 1. Required input

Terraria supplies the original Content directory. tModLoader supplies the gameplay assembly and loads the mod. They can use different Steam libraries.

| Item | Default |
|---|---|
| Game directory | Run `try_set_game_dir` with no arguments. It searches Steam libraries for Terraria (105600) and tModLoader (1281930). |
| Game textures | Check paths with `target=tml`. |
| Mod builds, world generation and preset creation | Use `target=tml` for path and runtime checks. |
| Code inspection | Use `target=code` for both checks. This requires the installed `tModLoader.dll`. |

## 2. Steps

Run the required checks in order, including in `codemode`.
Wait for each result before starting the next check.

For game textures, complete steps 1 to 3.

Reuse successful checks only for the same workspace and target in the current session. Reuse requires unchanged paths, game build and prerequisites. Repeat the affected checks after a path, build or prerequisite change.

1. Reuse recorded paths only when all required directories are present. Otherwise, run `try_set_game_dir` before asking the player.
2. Run `check_game_paths` with the selected target. Check the reported directories, versions and fallback warnings.
3. If recorded paths are stale, repeat discovery. Ask only for directories that discovery could not locate. Record them with `set_game_dir`. Use `gameDir` for Terraria and `tmlDir` for tModLoader. Repeat the path check before continuing.
4. Only after `check_game_paths` returns PASS, run `check_runtime` with the selected target. If prerequisites are missing, run `install_runtime` with the same target. It checks existing dependencies and does not download an SDK. Follow the reported recovery steps. Run `check_runtime` again after the repair.

Use the toolchains supplied by Pi Desktop and tModLoader. Pi Desktop runs the precompiled inspector, C# diagnostics and XNB reader. If the host runtime is missing, check Pi Desktop. Restore damaged helper files by updating the workspace. For a missing native build runtime, verify the tModLoader installation. Standard workflows require no separate SDK installation.

Keep the two game directories separate. Never install a loader into Terraria. Check each Workshop separately. A missing Workshop directory does not establish subscription status or prevent local work.

## 3. Acceptance

- For a build, both game directories and the Terraria Content directory are verified. Check the installation directory separately before deployment.
- `check_game_paths` returns PASS for the recorded paths.
- `check_runtime` returns PASS for the selected target. Only a successful build verifies compilation.

## 4. Common errors

| Symptom | Action |
|---|---|
| Discovery misses an installation | Ask for the missing directory. Record it with `set_game_dir`. |
| The runtime is incomplete | Run `install_runtime`. Check the result with `check_runtime`. |
| The selected location differs from the supplied path | Check the fallback warning and confirm the intended installation before deploying. |

Check the tModLoader branch and version. Install only on stable. Use the installation verification returned by install_mod.

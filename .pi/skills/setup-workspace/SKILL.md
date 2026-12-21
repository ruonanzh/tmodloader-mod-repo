---
name: setup-workspace
description: "Always read and follow this skill before starting any task in the tModLoader workspace, including answering simple questions. Complete the required workspace checks before investigating game data, reading examples or creating a project. Reuse successful checks only as allowed by this skill."
---

# Get the workspace ready

**Goal**. Verify the prerequisites for the requested task.

## 1. Required input

Terraria supplies the original Content directory. tModLoader supplies the gameplay assembly and loads the mod. They can use different Steam libraries.

| Item | Default |
|---|---|
| Game directory | Run `try_set_game_dir` with no arguments. It searches Steam libraries for Terraria (105600) and tModLoader (1281930). |
| Mod build | Use `target=tml` for path and runtime checks. |
| Code inspection | Use `target=code` for both checks. This requires the installed `tModLoader.dll`. |

## 2. Steps

Run each step separately. Wait for its result before starting the next step. This also applies inside `codemode`. Never run discovery, path checks, and runtime checks in parallel. Wait for setup to pass before looking up game data or calling `create_mod_folder`.

Reuse successful checks only for the same workspace and target in the current session. Reuse requires unchanged paths, game build and prerequisites. Repeat the affected checks after a change or a failed lookup.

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

Check the tModLoader branch and version. Install only on stable. Verify the internal name and receipt against the installed .tmod file.

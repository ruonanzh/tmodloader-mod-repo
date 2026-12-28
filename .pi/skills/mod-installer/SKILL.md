---
name: mod-installer
description: 'Use when the player wants to install, try, or uninstall a workspace mod. Covers game files, restart, and gameplay checks.'
---

# Install a mod into the game

**Goal**. Install or uninstall the game copy requested by the player.

## 1. Install

Start this procedure only when the player asks to install the mod in their game. Use the bound project. Follow `setup-workspace` if the paths changed.

If validation is missing or stale, run `validate_mod` again. After it passes, run `install_mod` with `modDir=your_mods/<mod_directory_name>` and `action=install`.

Replace the placeholder with the actual directory name. Follow the next step returned by `install_mod`. Use the display name in player instructions and the internal name for troubleshooting.

Bundled characters and worlds appear in their selection lists when the enabled mod loads.

When updating a preset, explain that existing saves keep their progress. To use the updated preset, the player can delete the old copy in the game and reload the mod. This deletes the old progress.

### Name conflicts

When `install_mod` suggests an available internal name for a new mod's first installation:

1. Use the suggested internal name in the bound project.
2. For a project with C# source, rename `src/<InternalName>/` and update affected C# namespaces, localization keys, asset paths and internal references. For a preset-only project, write the suggested internal name as the only line in `preset-name.txt` at the project root.
3. Keep the workspace directory and player-facing display name unchanged.
4. Run `validate_mod` to rebuild the mod.
5. Repeat any checks affected by the name change.
6. Retry `install_mod` after validation passes.

The player's installation request covers this retry.
Tell the player that the existing mod was preserved.

Renaming the `.tmod` file alone does not change its internal name.

For an existing mod, uncertain ownership or a conflict without a suggested name, stop and report the conflict.
Preserve installed copies, installation receipts, saved content and unrelated mods.

## 2. Uninstall

Before removal, have the player disable the package and close the game. When the player requests removal, run `install_mod` with the same `modDir` and `action="uninstall"`. The workspace source stays available for reinstallation. Uninstalling the mod leaves imported saves in place.

If the tool reports changed or unrecorded files, tell the player which copy needs review. If the receipt disagrees with the installed files, preserve both. Do not delete player saves or change unrelated packages.

## 3. Restart

Open tModLoader. Enable the mod in Manage Mods and reload. Leave unrelated packages unchanged.

## 4. Check the log

When checking a new tModLoader installation, read the current launch log if available. Identify the internal mod name and check for loading errors. A mod count alone cannot identify the installed project.

Distinguish installing a file, enabling a mod and observing the change in tModLoader.

## 5. Check capability behavior

Ask the player to check the requested effect and an unaffected case. For example, compare the recipe with seven Dirt Blocks and with one fewer.

After removal, use a fresh run to check the original behavior. For a text change, compare the targeted label and one unchanged label.

Say whether each result came from visible play or a headless run. See [failure checks](../../../docs/traps.md) if the result differs.

Use `mod-page` for a finished-mod summary only when the session has a writable bound mod directory. Otherwise, summarize in text.

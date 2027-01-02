---
name: mod-installer
description: Install and update tModLoader mods. Resolve filename and internal name conflicts.
---

# Install a tModLoader mod

Install only when the player requests it. Use the bound project.

Follow [workspace setup](../setup-workspace/SKILL.md) if the paths changed.
Run `validate_mod` if validation is missing or stale.

## Install or update

Example: install or update Star Sword.

`install_mod`

```json
{"modDir":"your_mods/star_sword"}
```

Use the same project for an update.
Check the installed path returned by the tool.

## Filename conflicts

The tool selects an available filename automatically.

Example: `StarSword.tmod` and `StarSword_pimod.tmod`
are already taken. The tool installs `StarSword_pimod1.tmod`.

The internal name remains `StarSword`.
The next installation updates `StarSword_pimod1.tmod`.

## Internal name conflicts

tModLoader identifies a mod by its internal name.
Changing the filename alone cannot resolve an internal name conflict.

For a new mod, use the internal name suggested by
`validate_mod` or `install_mod`.

Resolve conflicts before creating worlds or characters
that use the mod's content.

Example: change `StarSword` to `StarSword_pimod`.

- Code mod: rename `src/StarSword/` to `src/StarSword_pimod/`.
  Update affected namespaces, localization keys, asset paths and references.
- Preset-only mod: write `StarSword_pimod` in `preset-name.txt`
  at the project root.

Keep the workspace directory and display name unchanged.
Update references to the old internal name in existing presets.

Run `validate_mod` again.
Retry `install_mod` only if the player already requested installation.

For an existing mod, preserve its internal name and report the conflict.

## Enable the mod

Use the display name when telling the player how to find the mod.

- Disabled: open Manage Mods, enable the mod and reload.
- Enabled: reload mods to apply the update.
- Unknown: check Manage Mods and enable the mod if necessary.

Bundled characters and worlds appear when the enabled mod loads.
Existing saves keep their progress.

To use an updated preset, the player can delete the old copy
in the game and reload the mod. This deletes the old progress.

## Check the result

When checking the current launch log, identify the mod by its
internal name and check for loading errors.

Report installation, enablement, loading and gameplay separately.

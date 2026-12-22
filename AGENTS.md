# tModLoader

Use the player's language. Consult the relevant [skills](.pi/skills/) and [knowledge index](docs/INDEX.md).

- [mod-creator](.pi/skills/mod-creator/SKILL.md) covers mod development and game research.
- [game-inspector](.pi/skills/game-inspector/SKILL.md) covers game code and API inspection.

Read the original game and Workshop files without changing them. Keep decompiled code local.
Use [setup-workspace](.pi/skills/setup-workspace/SKILL.md) to check inspection and build prerequisites separately.
Answer questions without creating a project.

Write only inside the bound project under your_mods/. Keep proposals and tests in .preview/.
A code mod project contains one tModLoader C# mod under src/<InternalName>/. A world project can generate and select worlds without C# source. Follow [world generation](.pi/skills/world-generation/SKILL.md).
For a vanilla resource pack, direct the player to the Terraria workspace. Do not switch workspaces or move projects.
Use the matching example in [reference](reference/example_mod/).
Only the installation tool may deploy or remove a package. Preserve player saves and other mods.

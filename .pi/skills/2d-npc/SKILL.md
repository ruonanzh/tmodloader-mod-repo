---
name: 2d-npc
description: Draw and repair enemy or critter poses across animation states.
---

# Draw and repair enemy or critter poses across animation states

Follow [Terraria pixel art](../2d-art/SKILL.md) for approval, review and integration.
For a single pose, see [static images](../2d-static/SKILL.md).
For cell mapping, see [sprite sheets](../2d-sheet/SKILL.md).
To play a recolored or edited sheet, see
[Preview an animation](../2d-sheet/SKILL.md#preview-an-animation).

Check the vanilla NPC's `npcFrameCount` in
[NPCs](../../../docs/game-data/npcs.tsv).

For a single-column sheet, divide the PNG height
by the frame count to get the frame height.

Examples:

| NPC | Texture | PNG size | Frames | Frame size |
|---|---|---|---|---|
| Blue Slime | `Images/NPC_1` | 32 × 52 | 2 | 32 × 26 |
| Snail | `Images/NPC_359` | 30 × 120 | 6 | 30 × 20 |

Check the drawing code for custom layouts
and actions that share frames.

For a new animated character, follow
[character animation](../2d-animation/SKILL.md).

For default NPC drawing, use a left-facing sprite.
If the original faces right, mirror a copy of the sheet
or adjust the [drawing direction](../npc/SKILL.md#set-the-facing-direction).

For a replacement, match the facing direction
and pose of the original vanilla sprite.

Review the finished pose before assembly. For a page, use one scale and pitch, then crop each corrected cell.

Example: Blue Slime (`NPC_1`).
Start with the resting shape and its most compressed pose. Review the silhouette and ground contact before drawing transitions.
Check both 26-row cells in idle, moving and special states.
Watch the original grayscale texture under game tint. Compare facing, landing and acceleration.

Repair only the faulty cell. Review every action that uses the repaired cell. Preserve the first output for comparison.
For segmented creatures or phase changes, trace separate parts, heads and custom drawing.
For a boss, check whether a phase change also changes the [map head](../2d-icon/SKILL.md#npc-and-boss-map-heads).

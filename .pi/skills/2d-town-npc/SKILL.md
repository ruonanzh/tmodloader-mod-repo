---
name: 2d-town-npc
description: Create town NPC variants, heads and walk cycles.
---

# Create town NPC variants, heads and walk cycles

Follow [Terraria pixel art](../2d-art/SKILL.md) for approval, review and integration.
For a single pose, see [static images](../2d-static/SKILL.md).
For cell mapping, see [sprite sheets](../2d-sheet/SKILL.md).
To play a recolored or edited sheet, see
[Preview an animation](../2d-sheet/SKILL.md#preview-an-animation).

Read TownNPCProfiles.cs, Main.cs and NPC.cs. Confirm the body, head and variant keys together.
Match each [map head](../2d-icon/SKILL.md#npc-and-boss-map-heads) to its variant. Check the dialogue portrait separately.
For the Siamese cat, check for 28 cells of 44 by 40 pixels before editing the sheet. Check that the other five variants remain unchanged.
The Guide's normal and shimmer bodies both measure 40 by 1456. Verify head IDs 1 and 72 separately.
Check a new resident's own registration. ExamplePerson registers 25 frames despite borrowing Guide animation.

## Character poses

For a new animated resident, follow
[character animation](../2d-animation/SKILL.md).

Describe alternating steps and opposite arm swings. Keep one scale, facing and baseline across cells. Preserve natural foot lifts.

The Guide's original sprite faces left.
When reusing the Guide's animation, match this direction
across the complete sheet.
For the Guide, keep standing 0 and airborne 1 separate. Walk uses 2 through 15.
Check interactions at 16 through 20 and directional hands and accessories at 21 through 25 against actual reachable states.

## Walk cycle

Follow [character animation](../2d-animation/SKILL.md)
to create the starting frame and generate motion.

Check alternating footsteps, arm movement and facing.
Keep the character's head and equipment consistent.

Map the selected frames to the walking cells.
Check the transition between standing and walking.

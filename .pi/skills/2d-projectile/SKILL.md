---
name: 2d-projectile
description: Create poses for pets that follow the player or check frames for rotating projectiles.
---

# Create following pet poses or check rotating projectile frames

Follow [Terraria pixel art](../2d-art/SKILL.md) for approval, review and integration.
For cell mapping, see [sprite sheets](../2d-sheet/SKILL.md).
To play a recolored or edited sheet, see
[Preview an animation](../2d-sheet/SKILL.md#preview-an-animation).

For pet behavior, see [summons](../summon/SKILL.md).

Trace Projectile.cs and Main.cs to confirm the drawing owner. For a town pet, use [town NPCs](../2d-town-npc/SKILL.md).
For a new animated pet or minion, follow
[character animation](../2d-animation/SKILL.md).

Keep the same facing direction and pixel scale across frames.

## Projectile artwork

Use the projectile texture for flight and the item texture for the inventory.
Use [visual effects](../visual-effects/SKILL.md#choose-the-artwork) for the trail.

Example: recolor the Wooden Arrow projectile for an ice arrow.

`find_game_asset`

```json
{"action":"extract","key":"Images/Projectile_1"}
```

`process_2d_asset`

```json
{"action":"recolor","type":"image","source":"<Projectile_1_png>","mode":"gradient","gradient":["#07182C","#127BC5","#9CEFFF","#FFFFFF"],"out":"your_mods/star/.preview/arrow_v1.png"}
```

For a pet or minion that walks on the ground, use the standing frame.
For default drawing at scale 1 without rotation, set `DrawOriginOffsetY`
to the projectile height minus the foot position measured from the top of the frame.

Example: extract the Puppy sheet.

`find_game_asset`

```json
{"action":"extract","key":"Images/Projectile_334"}
```

Example: check the standing pose of the Puppy.

`preview_2d_asset`

```json
{"type":"on_ground","source":"<Projectile_334_png>","frames":11,"frame":0}
```

## Check movement

For Projectile_111, verify the 48 by 320 sheet before editing. Use the original pose and approved design for new art.

Idle uses 0, running uses 0 through 6, rising uses 4, falling uses 6 and following uses 7.
Review shared poses after every repair. Correct reversed cells individually after checking game flips.
For rotation, trace the draw origin and offsets. Check the center across angles and both directions.
Test summon, turn, jump, catch-up and dismissal.
For pets and minions, check the [summoning item and buff icons](../2d-icon/SKILL.md) separately.

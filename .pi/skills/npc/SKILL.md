---
name: npc
description: Create or modify Terraria enemies, critters and other non-town NPCs with tModLoader. Covers defaults, natural spawning, AI, animation, loot and multiplayer.
---

# NPCs

Use `ModNPC` to create an NPC and `GlobalNPC` to change an existing NPC.
Use [bosses](../boss/SKILL.md) for encounters and [town NPCs](../town-npc/SKILL.md) for residents.

For a question, look up the relevant behavior and answer without creating a project.
For implementation, follow [mod-creator](../mod-creator/SKILL.md).

For a custom spawn region, see [biomes](../biome/SKILL.md).

## Find an existing NPC

Search [npcs.tsv](../../../docs/game-data/npcs.tsv) or [enemies.tsv](../../../docs/game-data/enemies.tsv) by name, key or ID.

```sh
rg -w 'Zombie|BlueSlime' docs/game-data/npcs.tsv
```

Check whether the request affects one type or several variants.
Use the table's `type` column for the base type and `id` for the net ID.
Check `NPC.type` or `NPC.netID` as appropriate.
Use `SetDefaultsFromNetId()` when a default change depends on a negative net ID.
Inspect game code for type-specific checks in AI, spawning and drops.

## Create an NPC

Set per-instance stats and behavior in `SetDefaults()`.
Set shared properties such as frame count and NPC sets in `SetStaticDefaults()`.

For example, create a Cave Walker with the Zombie sprite and behavior.
It has 70 maximum health and can spawn in the Caverns outside towns and invasions.

```csharp
using Terraria;
using Terraria.GameContent.ItemDropRules;
using Terraria.ID;
using Terraria.ModLoader;

namespace MyMod.NPCs;

public sealed class CaveWalker : ModNPC
{
    public override string Texture => $"Terraria/Images/NPC_{NPCID.Zombie}";

    public override void SetStaticDefaults()
    {
        Main.npcFrameCount[Type] = Main.npcFrameCount[NPCID.Zombie];
    }

    public override void SetDefaults()
    {
        NPC.CloneDefaults(NPCID.Zombie);
        NPC.lifeMax = 70;
        AIType = NPCID.Zombie;
        AnimationType = NPCID.Zombie;
    }

    public override float SpawnChance(NPCSpawnInfo spawnInfo)
    {
        return spawnInfo.Player.ZoneRockLayerHeight
            && !spawnInfo.PlayerInTown
            && !spawnInfo.Invasion
            && !spawnInfo.Water
            ? 0.15f : 0f;
    }

    public override void ModifyNPCLoot(NPCLoot npcLoot)
    {
        npcLoot.Add(ItemDropRule.Common(ItemID.StoneBlock, 4, 1, 3));
    }
}
```

`CloneDefaults()` copies instance defaults and preserves the mod NPC's identity.
`AIType` and `AnimationType` reuse vanilla behavior and framing separately.
Register the frame count for the modded type to match its texture.
Use [NPC art](../2d-npc/SKILL.md) for a new sprite sheet.
Use [localization](../localization/SKILL.md) for `Mods.MyMod.NPCs.CaveWalker.DisplayName` and other player-facing text.

## Animate a custom NPC

Use [character animation](../2d-animation/SKILL.md) to create the artwork.
For an existing animation, check the original frame layout and selection logic.
For a custom animation, register the total frame count and select the frame in `FindFrame()`.

### Set the facing direction

Terraria's default NPC drawing flips the texture
horizontally when `NPC.spriteDirection` is 1.

When your AI controls the facing direction, match
the original sprite to the intended direction.

Example: the original sprite faces left.

```csharp
NPC.spriteDirection = NPC.direction;
```

Example: the original sprite faces right.

```csharp
NPC.spriteDirection = -NPC.direction;
```

For custom drawing, select the flip according to
the original sprite and the intended direction.

### Align a grounded NPC

Check the standing frame in the animation preview.
Use the feet as the ground contact point.

With default NPC drawing at scale 1, a positive
`DrawOffsetY` moves the sprite down.
The game already adds 4 pixels.

Set the remaining offset in `SetDefaults()`.

Example: 28 transparent pixels below the feet.

```csharp
DrawOffsetY = 28f - 4f;
```

Example: 2 transparent pixels below the feet after trimming.

```csharp
DrawOffsetY = 2f - 4f;
```

Keep the same offset throughout the walk cycle.
For custom drawing, align the draw origin with the feet.

### Loop one action

Example: eight flying frames, six ticks per frame.

```csharp
public override void SetStaticDefaults()
{
    Main.npcFrameCount[Type] = 8;
}

public override void FindFrame(int frameHeight)
{
    int frame = (int)(NPC.frameCounter / 6) % 8;
    NPC.frame.Y = frame * frameHeight;
    NPC.frameCounter++;
}
```

### Switch between actions

Example: a character has eight walking frames followed by six attack frames.
The NPC's AI stores the current action in `NPC.ai[0]` and elapsed action ticks in `NPC.ai[1]`.
Reset the timer when the action changes.

```csharp
public override void SetStaticDefaults()
{
    Main.npcFrameCount[Type] = 14;
}

public override void FindFrame(int frameHeight)
{
    int ticks = (int)NPC.ai[1];

    int frame = NPC.ai[0] == 1f
        ? 8 + System.Math.Min(ticks / 8, 5)
        : (ticks / 6) % 8;

    NPC.frame.Y = frame * frameHeight;
}
```

Adapt the ranges and timing to the actual sheet.
Use the AI to control movement, combat and transitions.
See [combine character animations](../2d-sheet/SKILL.md#combine-character-animations) to assemble a single sheet.

### Draw separate action sheets

Use `PreDraw()` to select a texture and drawing origin
for each action.

This example uses left-facing sprites.

Example: an assassin uses separate walking and attack
sheets. Both sheets have 144 by 116 frames.

```csharp
public override bool PreDraw(
    SpriteBatch spriteBatch,
    Vector2 screenPos,
    Color drawColor)
{
    bool attacking = NPC.ai[0] == 1f;

    Texture2D texture = attacking
        ? attackTexture.Value
        : walkTexture.Value;

    int ticks = (int)NPC.ai[1];
    int frame = attacking
        ? Math.Min(ticks / 8, 5)
        : (ticks / 6) % 8;

    Rectangle source = new Rectangle(
        0, frame * 116, 144, 116
    );

    Vector2 origin = new Vector2(72, 84);

    bool flip = NPC.spriteDirection == 1;

    if (flip)
        origin.X = source.Width - origin.X;

    spriteBatch.Draw(
        texture,
        NPC.Bottom - screenPos,
        source,
        NPC.GetAlpha(drawColor),
        NPC.rotation,
        origin,
        1f,
        flip
            ? SpriteEffects.FlipHorizontally
            : SpriteEffects.None,
        0f
    );

    return false;
}
```

Load the action textures on the client.
Adapt the frame ranges and origin to the artwork.
Check both directions and the transition between actions.

## Modify an existing NPC

Use `AppliesToEntity()` to scope per-NPC hooks to the intended type.
For example, change only the regular Blue Slime's base defense.

```csharp
public sealed class BlueSlimeDefense : GlobalNPC
{
    public override bool AppliesToEntity(NPC entity, bool lateInstantiation)
    {
        return entity.type == NPCID.BlueSlime;
    }

    public override void SetDefaults(NPC npc)
    {
        npc.defense = 5;
    }
}
```

Use `InstancePerEntity` when the global class owns separate mutable state for each NPC.
Use `EditSpawnPool()` to change the relative availability of existing types.
Match the spawn context and change the intended entries.
Use `ModifyNPCLoot()` for rules scoped to one NPC type.
For removals, identify the particular rule and condition before deleting it.
Loot rules register during loading. Put conditions that change during play inside the rule.

## Choose the behavior and lifecycle hooks

| Hook | Use |
| --- | --- |
| `OnSpawn()` | Initialize state from the spawn source |
| `SpawnChance()` | Give a new entity a relative natural spawn weight |
| `AI()` | Advance custom movement or combat behavior |
| `PreAI()` | Decide whether vanilla AI and the `AI()` hook run |
| `PostAI()` | Apply changes after the normal AI path |
| `FindFrame()` | Select a frame for a custom animation |
| `CheckDead()` | Allow death or defer it for a controlled transition |
| `OnKill()` | Apply a one-time effect after death |
| `SetBestiary()` | Register biome and descriptive information |

The spawn weight is relative to the current pool.
Use `spawnInfo.Player` for player context.
For critters, check `NPC.friendly`, `NPC.catchItem` and `NPCID.Sets.CountsAsCritter`.
If the caught item releases the critter, set its `Item.makeNPC` and verify that the intended NPC appears.

Keep shared decisions and NPC or hostile projectile spawning on the server or in single-player.
AI hooks can execute on both server and clients.
Use `NPC.ai` for synchronized AI values and set `NPC.netUpdate` on state changes that clients need.
Use matching `SendExtraAI()` and `ReceiveExtraAI()` hooks for state outside the AI array.
See [multiplayer](../multiplayer/SKILL.md).

Check normal despawn, death and any parent or child entities the NPC creates.
If a custom NPC must survive a world reload, verify `NeedSaving()`, `SaveData()` and `LoadData()`.
Check the despawn effect of `NeedSaving()` before using it.

## Add conditional loot

In a GlobalNPC, register a rule for Zombies. The rule checks Hardmode when the NPC dies. Use Terraria.GameContent.ItemDropRules.

Inspection examples for the hook and its callers.

`inspect_game_api`

```json
{"action":"members","target":"Terraria.ModLoader.GlobalNPC"}
```

`inspect_game_code`

```json
{"action":"search","target":"NPCLoader.ModifyNPCLoot(","context":1,"limit":3}
```

C# example.

```csharp
public override void ModifyNPCLoot(NPC npc, NPCLoot npcLoot)
{
    if (npc.type == NPCID.Zombie)
        npcLoot.Add(ItemDropRule.ByCondition(new Conditions.IsHardmode(), ItemID.Amethyst, 8));
}
```

Optional [test example](../../../reference/effect-tests/npc/conditional-loot.cs). Check eligibility and the registered chance separately. A single kill cannot establish the drop rate.

## Optional tests

The [NPC example](../../../reference/effect-tests/npc.cs)
checks NPC defaults, spawn conditions and registered drop rules.

Adapt the example to the behavior you want to verify.

```sh
node tools/headless-test/run.ts your_mods/cave_walker effect npc.cs
```

Use a disposable world when the behavior depends on terrain
or natural spawning.

For an enemy with 120 life in Classic mode, change the life check after initialization.

```csharp
if (npc.lifeMax != 120) throw new Exception("Expected 120 life.");
```

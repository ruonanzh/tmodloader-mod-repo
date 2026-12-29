---
name: town-npc
description: Create or modify Terraria town residents with tModLoader. Covers housing, move-in requirements, names, dialogue, shops, combat and persistent state.
---

# Town NPCs

Use `ModNPC` for a new resident and `GlobalNPC` to change an existing resident.
Use [town NPC art](../2d-town-npc/SKILL.md) for a new body, head or variant.

For a question, inspect the relevant behavior and answer without creating a project.
For implementation, follow [mod-creator](../mod-creator/SKILL.md).

## Find an existing resident

Search [npcs.tsv](../../../docs/game-data/npcs.tsv) for the NPC's key and check the `townNPC` column.
Check `NPCID.Sets.ActsLikeTownNPC` if the character acts like a resident but has a different housing lifecycle.
Inspect the relevant dialogue, shop or world-spawn code when changing an existing resident.

## Create a resident

Set `NPC.townNPC`, `NPC.friendly` and the passive AI.
Register a head using `[AutoloadHead]` for the housing UI.
Use `CanTownNPCSpawn()` for the move-in requirement.
The game checks that the resident is absent and handles housing separately.

For example, create a Cave Supplier using the Guide's body and head textures.
The resident becomes eligible after the Eye of Cthulhu is defeated.
The shop sells Torches at any time and Glowsticks at night.

```csharp
using Terraria;
using Terraria.ID;
using Terraria.Localization;
using Terraria.ModLoader;

namespace MyMod.NPCs;

[AutoloadHead]
public sealed class CaveSupplier : ModNPC
{
    private const string ShopName = "Supplies";

    public override string Texture => $"Terraria/Images/NPC_{NPCID.Guide}";
    public override string HeadTexture => "Terraria/Images/NPC_Head_1";

    public override void SetStaticDefaults()
    {
        Main.npcFrameCount[Type] = Main.npcFrameCount[NPCID.Guide];
        NPCID.Sets.ExtraFramesCount[Type] = NPCID.Sets.ExtraFramesCount[NPCID.Guide];
        NPCID.Sets.AttackFrameCount[Type] = NPCID.Sets.AttackFrameCount[NPCID.Guide];
        NPCID.Sets.AttackType[Type] = NPCID.Sets.AttackType[NPCID.Guide];
        NPCID.Sets.AttackTime[Type] = NPCID.Sets.AttackTime[NPCID.Guide];
        NPCID.Sets.AttackAverageChance[Type] = NPCID.Sets.AttackAverageChance[NPCID.Guide];
        NPCID.Sets.DangerDetectRange[Type] = NPCID.Sets.DangerDetectRange[NPCID.Guide];
    }

    public override void SetDefaults()
    {
        NPC.CloneDefaults(NPCID.Guide);
        NPC.townNPC = true;
        NPC.friendly = true;
        NPC.aiStyle = NPCAIStyleID.Passive;
        AnimationType = NPCID.Guide;
    }

    public override bool CanTownNPCSpawn(int numTownNPCs) => NPC.downedBoss1;

    public override string GetChat() =>
        Language.GetTextValue($"Mods.{Mod.Name}.NPCs.{Name}.Chat.Welcome");

    public override void SetChatButtons(ref string button, ref string button2)
    {
        button = Language.GetTextValue("LegacyInterface.28");
    }

    public override void OnChatButtonClicked(bool firstButton, ref string shopName)
    {
        if (firstButton)
            shopName = ShopName;
    }

    public override void AddShops()
    {
        new NPCShop(Type, ShopName)
            .Add(ItemID.Torch)
            .Add(ItemID.Glowstick, Condition.TimeNight)
            .Register();
    }

    public override void TownNPCAttackStrength(ref int damage, ref float knockback)
    {
        damage = 12;
        knockback = 2f;
    }

    public override void TownNPCAttackCooldown(ref int cooldown, ref int randExtraCooldown)
    {
        cooldown = 30;
        randExtraCooldown = 15;
    }

    public override void TownNPCAttackProj(ref int projType, ref int attackDelay)
    {
        projType = ProjectileID.WoodenArrowFriendly;
        attackDelay = 5;
    }

    public override void TownNPCAttackProjSpeed(
        ref float multiplier, ref float gravityCorrection, ref float randomOffset)
    {
        multiplier = 12f;
    }
}
```

For an internal mod name of `MyMod`, add `Mods.MyMod.NPCs.CaveSupplier.DisplayName` and `Mods.MyMod.NPCs.CaveSupplier.Chat.Welcome` to the [localization files](../localization/SKILL.md).
For example, set the welcome line to "Heading underground? Take some light."
Use `SetNPCNameList()` for the resident's possible individual names.
Use `NPCHappiness` for neighbor and biome preferences if the request changes prices or happiness.

For inventory-based move-in requirements, check the inventories of active players and handle the case where any qualifying player satisfies the requirement.
Use `TownNPCProfile()` when the resident has multiple registered body and head variants.
Verify normal and shimmer appearances separately if the NPC supports both.

## Change an existing town NPC's appearance

Use `GlobalNPC.ModifyTownNPCProfile()` to replace a resident's
appearance. Return `null` for NPCs and variants that should
keep their existing profile.

Check `TownNPCProfiles` for the vanilla texture paths,
head IDs and party variants.

Example: find the Guide's profile.

`inspect_game_code`

```json
{"action":"search","target":"LegacyWithSimpleShimmer(\"Guide\"","context":2,"limit":3}
```

Example: give the Guide a dark green shirt.
Use the [recolored sprite sheet](../2d-town-npc/SKILL.md#reuse-or-recolor)
for the normal appearance. Keep the original Shimmer appearance.

```csharp
using Terraria;
using Terraria.GameContent;
using Terraria.ID;
using Terraria.ModLoader;

public sealed class GreenGuide : GlobalNPC
{
    private ITownNPCProfile guideProfile;

    public override ITownNPCProfile ModifyTownNPCProfile(NPC npc)
    {
        if (npc.type != NPCID.Guide ||
            npc.townNpcVariationIndex != 0)
            return null;

        return guideProfile ??= new Profiles.DefaultNPCProfile(
            "MyMod/Assets/Guide_Default", 1);
    }
}
```

`DefaultNPCProfile` reuses the body texture during parties
unless you supply a separate party texture.

`LegacyNPCProfile` expects a separate party texture by default.
Set `uniquePartyTexture: false` when the vanilla profile
reuses its body texture. Normal and Shimmer variants can
have different settings.

## Use custom animations

When reusing the Guide's animation, match its frame layout
and the actions used by the resident.

Use a left-facing sheet with the default Guide animation.
For a right-facing original, mirror a copy of the complete
vertical sheet. Keep the player's original PNG unchanged.

For example, replace the Guide's walking cells 2 through 15 with fourteen aligned walking poses.
Keep the other required poses and the head texture.

Check the bottom transparent margin of the standing frame
in the animation preview.

Example: the standing frame has 34 transparent pixels
below the feet. The default NPC draw code adds 4 pixels
at scale 1. Set the remaining offset in `SetDefaults()`.

```csharp
DrawOffsetY = 34f - 4f;
```

Keep the same offset throughout the walk cycle.
See [Align a grounded NPC](../npc/SKILL.md#align-a-grounded-npc).

For a custom layout, register the corresponding frame counts and implement the frame selection.
See [town NPC art](../2d-town-npc/SKILL.md) for variants, interaction poses and walking cells.

## Modify an existing resident

Scope `GlobalNPC` hooks to the requested NPC type.
Use `GetChat()` to adjust dialogue and `ModifyShop()` to change standard shop entries.
For example, add Fallen Stars to the Merchant's regular shop at night.

```csharp
public sealed class MerchantStock : GlobalNPC
{
    public override bool AppliesToEntity(NPC entity, bool lateInstantiation)
    {
        return entity.type == NPCID.Merchant;
    }

    public override void ModifyShop(NPCShop shop)
    {
        if (shop.NpcType == NPCID.Merchant && shop.Name == "Shop"
            && !shop.TryGetEntry(ItemID.FallenStar, out _))
            shop.Add(ItemID.FallenStar, Condition.TimeNight);
    }
}
```

Use `ModifyActiveShop()` when stock must depend on the open NPC instance.
In that hook, preserve reserved slots whose item has `IsAir` set.
Use `SetupTravelShop()` for the Traveling Merchant's rotating inventory.
For a custom base price, set `Item.shopCustomPrice` on the registered shop item. Check the displayed price after happiness adjustments.

## Unlock stock during play

In a GlobalNPC, use a condition on the entry. The Merchant sells Amethyst after King Slime dies.

Inspection examples for the hook and its callers.

`inspect_game_api`

```json
{"action":"members","target":"Terraria.ModLoader.GlobalNPC"}
```

`inspect_game_code`

```json
{"action":"search","target":"NPCLoader.ModifyShop(","context":1,"limit":3}
```

C# example.

```csharp
public override void ModifyShop(NPCShop shop)
{
    if (shop.NpcType == NPCID.Merchant)
        shop.Add(ItemID.Amethyst, Condition.DownedKingSlime);
}
```

## State and multiplayer

Dialogue and shop buttons run on the local client.
Use the existing shop flow for standard purchases.
For a custom button that performs a shared action, send a request and validate the sender, NPC, proximity and required resources on the server.
See [multiplayer](../multiplayer/SKILL.md).

Use NPC `SaveData()` and `LoadData()` for custom resident state.
Use a `ModSystem` for progression that belongs to the world rather than one resident.
For approved tests, check first move-in, death and return,
and save and reload when relevant.
Use NPC synchronization for custom state that clients need immediately.

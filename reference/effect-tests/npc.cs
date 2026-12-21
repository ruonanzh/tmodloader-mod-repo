#nullable enable
using System;
using System.Linq;
using Terraria;
using Terraria.DataStructures;
using Terraria.GameContent.ItemDropRules;
using Terraria.ID;
using Terraria.ModLoader;

namespace LabEffect;

public sealed class NpcTest : IEffectTest
{
    public object Run(Mod? target)
    {
        if (target is null)
            throw new InvalidOperationException("Load the mod containing CaveWalker.");

        int type = target.Find<ModNPC>("CaveWalker").Type;
        var npc = new NPC();
        npc.SetDefaults(type, new NPCSpawnParams { gameModeData = GameModeData.NormalMode });
        var caveWalker = npc.ModNPC;
        if (caveWalker is null || npc.type != type || npc.friendly || npc.lifeMax != 70
            || npc.life != npc.lifeMax || caveWalker.AIType != NPCID.Zombie
            || caveWalker.AnimationType != NPCID.Zombie
            || Main.npcFrameCount[type] != Main.npcFrameCount[NPCID.Zombie])
            throw new Exception("Expected a hostile 70-health Cave Walker with Zombie AI and framing.");

        var player = new Player { ZoneRockLayerHeight = true };
        var spawn = new NPCSpawnInfo { Player = player };
        float cavern = caveWalker.SpawnChance(spawn);
        spawn.PlayerInTown = true;
        float town = caveWalker.SpawnChance(spawn);
        spawn.PlayerInTown = false;
        spawn.Invasion = true;
        float invasion = caveWalker.SpawnChance(spawn);
        spawn.Invasion = false;
        spawn.Water = true;
        float water = caveWalker.SpawnChance(spawn);
        spawn.Water = false;
        player.ZoneRockLayerHeight = false;
        float surface = caveWalker.SpawnChance(spawn);
        if (!(Math.Abs(cavern - 0.15f) < 0.0001f)
            || town != 0f || invasion != 0f || water != 0f || surface != 0f)
            throw new Exception($"Unexpected spawn weights. Cavern {cavern}, town {town}, invasion {invasion}, water {water}, surface {surface}.");

        var drops = Main.ItemDropsDB.GetRulesForNPCID(type, includeGlobalDrops: false)
            .OfType<CommonDrop>()
            .Where(rule => rule.itemId == ItemID.StoneBlock)
            .ToArray();
        if (drops.Length != 1 || drops[0].chanceNumerator != 1 || drops[0].chanceDenominator != 4
            || drops[0].amountDroppedMinimum != 1 || drops[0].amountDroppedMaximum != 3)
            throw new Exception("Expected one Stone Block rule with odds 1 in 4 and a stack of 1 to 3.");

        return new { npc.lifeMax, cavern, town, invasion, water, surface, dropCount = drops.Length };
    }
}

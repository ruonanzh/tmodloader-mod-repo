#nullable enable
using System;
using Microsoft.Xna.Framework;
using Terraria;
using Terraria.DataStructures;
using Terraria.ID;
using Terraria.ModLoader;

namespace LabEffect;

public sealed class BossTest : IEffectTest
{
    public object Run(Mod? target)
    {
        if (target is null)
            throw new InvalidOperationException("Load the mod containing GaleEye.");

        int type = target.Find<ModNPC>("GaleEye").Type;
        var npc = new NPC();
        npc.SetDefaults(type, new NPCSpawnParams { gameModeData = GameModeData.NormalMode });
        var galeEye = npc.ModNPC;
        int headIndex = npc.GetBossHeadTextureIndex();
        if (galeEye is null || !npc.boss || npc.lifeMax != 900 || headIndex < 0
            || !npc.noGravity || !npc.noTileCollide)
            throw new Exception("Expected a registered flying boss with 900 maximum health and a map icon.");

        Player oldPlayer = Main.player[0];
        int oldNetMode = Main.netMode;
        var player = new Player { active = true, whoAmI = 0 };
        Main.player[0] = player;
        try
        {
            npc.Center = Vector2.Zero;
            player.Center = new Vector2(200f, 0f);
            npc.target = 0;
            npc.life = 451;
            Main.netMode = NetmodeID.Server;
            galeEye.AI();
            float firstSpeed = npc.velocity.X;
            if (npc.ai[0] != 0f || Math.Abs(firstSpeed - 0.5f) > 0.0001f)
                throw new Exception($"Expected phase one above half health with 0.5 initial horizontal speed. Got {firstSpeed}.");

            npc.velocity = Vector2.Zero;
            npc.life = 450;
            npc.netUpdate = false;
            Main.netMode = NetmodeID.MultiplayerClient;
            galeEye.AI();
            if (npc.ai[0] != 0f || npc.netUpdate)
                throw new Exception("A multiplayer client should wait for the server to advance the phase.");

            npc.velocity = Vector2.Zero;
            Main.netMode = NetmodeID.Server;
            galeEye.AI();
            float secondSpeed = npc.velocity.X;
            if (npc.ai[0] != 1f || !npc.netUpdate || Math.Abs(secondSpeed - 1f) > 0.0001f)
                throw new Exception($"Expected a synchronized faster phase at half health. Got {secondSpeed}.");

            npc.life = 451;
            galeEye.AI();
            if (npc.ai[0] != 1f)
                throw new Exception("The second phase should persist when HP rises above half.");

            player.dead = true;
            npc.timeLeft = 120;
            galeEye.AI();
            if (npc.timeLeft != 30 || npc.velocity.Y != -6f)
                throw new Exception("Expected upward retreat and a 30-tick despawn request after losing the target.");

            return new { headIndex, firstSpeed, secondSpeed, retreatTicks = npc.timeLeft };
        }
        finally
        {
            Main.player[0] = oldPlayer;
            Main.netMode = oldNetMode;
        }
    }
}

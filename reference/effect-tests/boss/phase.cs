#nullable enable
using System;
using Terraria;
using Terraria.ModLoader;
using Microsoft.Xna.Framework;
using Terraria.DataStructures;

namespace LabEffect;

// Example. Adapt the setup and assertions to the requested effect.
public sealed class PhaseTest : IEffectTest
{
    public object Run(Mod? target)
    {
        var boss = new NPC();
        boss.SetDefaults(target!.Find<ModNPC>("GaleEye").Type,
            new NPCSpawnParams { gameModeData = GameModeData.NormalMode });
        Main.player[0] = new Player { active = true, whoAmI = 0, Center = new Vector2(200, 0) };
        boss.target = 0;
        boss.Center = Vector2.Zero;
        boss.life = boss.lifeMax / 2 + 1;
        boss.ModNPC.AI();
        if (boss.ai[0] != 0f || boss.ai[1] != 0f)
            throw new Exception("The charge timer started too early.");

        boss.life--;
        for (int tick = 1; tick < 60; tick++)
        {
            boss.ModNPC.AI();
            if (boss.velocity.X >= 12f)
                throw new Exception($"Early charge on tick {tick}.");
        }
        boss.ModNPC.AI();
        if (boss.ai[0] != 1f || boss.velocity.X != 12f || boss.ai[1] != 0f)
            throw new Exception("Expected a charge and timer reset on tick 60.");
        return new { phase = boss.ai[0], speed = boss.velocity.X, timer = boss.ai[1] };
    }
}

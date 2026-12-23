#nullable enable
using System;
using Terraria;
using Terraria.ModLoader;
using Microsoft.Xna.Framework;

namespace LabEffect;

// Example. Adapt the setup and assertions to the requested effect.
public sealed class HomingTest : IEffectTest
{
    public object Run(Mod? target)
    {
        var bolt = new Projectile();
        bolt.SetDefaults(target!.Find<ModProjectile>("GuideBolt").Type);
        bolt.Center = Vector2.Zero;
        var enemy = new NPC { active = true, lifeMax = 100, life = 100, chaseable = true };
        Main.npc[0] = enemy;
        enemy.Center = new Vector2(0f, 80f);
        bolt.velocity = new Vector2(8f, 0f);
        bolt.ModProjectile.AI();
        Vector2 turn = bolt.velocity;
        enemy.friendly = true;
        bolt.ModProjectile.AI();
        if (turn.Y <= 0 || turn.X >= 8f || bolt.velocity != turn)
            throw new Exception("Expected a turn toward the enemy and no turn toward a friendly NPC.");
        return new { turn.X, turn.Y };
    }
}

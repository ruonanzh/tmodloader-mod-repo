#nullable enable
using System;
using Microsoft.Xna.Framework;
using Terraria;
using Terraria.ModLoader;

namespace LabEffect;

public sealed class ProjectileTest : IEffectTest
{
    public object Run(Mod? target)
    {
        if (target == null)
            throw new Exception("This example needs the mod that defines ArcStaff and ArcBolt.");

        int boltType = target.Find<ModProjectile>("ArcBolt").Type;
        var staff = new Item(target.Find<ModItem>("ArcStaff").Type);
        if (staff.shoot != boltType)
            throw new Exception($"ArcStaff shoots type {staff.shoot}. Expected {boltType}.");

        var bolt = new Projectile();
        bolt.SetDefaults(staff.shoot);
        if (!bolt.friendly || bolt.hostile || bolt.DamageType != DamageClass.Magic ||
            bolt.penetrate != 1 || !bolt.tileCollide || bolt.timeLeft != 120)
            throw new Exception("ArcBolt has unexpected combat, collision or lifetime defaults.");

        bolt.velocity = new Vector2(4f, -1f);
        ProjectileLoader.ProjectileAI(bolt);
        float firstVerticalSpeed = bolt.velocity.Y;
        if (Math.Abs(firstVerticalSpeed - (-0.8f)) > 0.001f)
            throw new Exception($"Expected the first vertical velocity to be -0.8. Got {firstVerticalSpeed}.");

        for (int update = 0; update < 60; update++)
            ProjectileLoader.ProjectileAI(bolt);

        if (bolt.velocity.X != 4f || bolt.velocity.Y != 8f)
            throw new Exception($"Expected velocity (4, 8) after reaching the cap. Got {bolt.velocity}.");

        return new
        {
            projectileType = boltType,
            lifetimeTicks = bolt.timeLeft,
            firstVerticalSpeed,
            cappedVerticalSpeed = bolt.velocity.Y,
            horizontalSpeed = bolt.velocity.X
        };
    }
}

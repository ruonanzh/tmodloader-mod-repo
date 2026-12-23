#nullable enable
using System;
using Terraria;
using Terraria.ModLoader;

namespace LabEffect;

// Example only. Adapt the content names and checks to the requested behavior.
public sealed class MountTest : IEffectTest
{
    public object Run(Mod? target)
    {
        if (target == null)
            throw new Exception("Load the example mod first.");

        var mount = target.Find<ModMount>("HillRunner");
        int Jump(float speed)
        {
            int height = 6;
            mount.JumpHeight(new Player(), ref height, speed);
            return height;
        }
        int left = Jump(-4), right = Jump(4), slow = Jump(3), idle = Jump(0);
        if (left != 8 || right != 8 || slow != 6 || idle != 6)
            throw new Exception("Expected a jump bonus at speed 4 in either direction.");
        return new { left, right, slow, idle };
    }
}

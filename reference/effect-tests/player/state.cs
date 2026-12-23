#nullable enable
using System;
using Terraria;
using Terraria.ModLoader;

namespace LabEffect;

// Example. Adapt the setup and assertions to the requested effect.
public sealed class StateTest : IEffectTest
{
    public object Run(Mod? target)
    {
        var player = new Player { whoAmI = Main.myPlayer };
        Main.player[player.whoAmI] = player;

        int Defense()
        {
            player.ResetEffects();
            PlayerLoader.PostUpdateEquips(player);
            return (int)player.statDefense;
        }

        player.wet = false;
        int dry = Defense();
        player.wet = true;
        int wet = Defense();
        int repeated = Defense();
        player.wet = false;
        int removed = Defense();
        if (wet != dry + 4 || repeated != wet || removed != dry)
            throw new Exception($"Unexpected defense: {dry}, {wet}, {repeated}, {removed}.");
        return new { dry, wet, repeated, removed };
    }
}

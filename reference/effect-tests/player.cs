#nullable enable
using System;
using Terraria;
using Terraria.ModLoader;

namespace LabEffect;

public sealed class PlayerTest : IEffectTest
{
    public object Run(Mod? target)
    {
        if (target == null)
            throw new Exception("This example needs the mod that defines GuardCharm and GuardPlayer.");

        var charm = new Item(target.Find<ModItem>("GuardCharm").Type);
        if (!charm.accessory)
            throw new Exception("GuardCharm should be an accessory.");

        var wearer = new Player { whoAmI = Main.myPlayer };
        var other = new Player { whoAmI = 0 };
        Main.player[wearer.whoAmI] = wearer;

        int before = DefenseAfterUpdate(wearer);
        int otherBefore = DefenseAfterUpdate(other);
        wearer.ResetEffects();
        other.ResetEffects();
        ItemLoader.UpdateAccessory(charm, wearer, false);
        ItemLoader.UpdateAccessory(charm, wearer, false);
        PlayerLoader.PostUpdateEquips(wearer);
        int equipped = (int)wearer.statDefense;

        PlayerLoader.PostUpdateEquips(other);
        int otherDuring = (int)other.statDefense;
        int removed = DefenseAfterUpdate(wearer);

        wearer.ResetEffects();
        ItemLoader.UpdateAccessory(charm, wearer, false);
        PlayerLoader.PostUpdateEquips(wearer);
        int reequipped = (int)wearer.statDefense;

        if (equipped != before + 6 || reequipped != before + 6 || removed != before)
            throw new Exception($"Wearer defense was {before}, {equipped}, {removed}, {reequipped}.");
        if (otherDuring != otherBefore)
            throw new Exception($"Unequipped player defense changed from {otherBefore} to {otherDuring}.");

        return new { before, equipped, removed, reequipped, otherBefore, otherDuring };
    }

    private static int DefenseAfterUpdate(Player player)
    {
        player.ResetEffects();
        PlayerLoader.PostUpdateEquips(player);
        return (int)player.statDefense;
    }
}

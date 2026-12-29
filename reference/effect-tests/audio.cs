#nullable enable
using System;
using Terraria;
using Terraria.ID;
using Terraria.ModLoader;

namespace LabEffect;

// Example: adapt the item name and sound. This checks assignment only.
public sealed class AudioTest : IEffectTest
{
    public object Run(Mod? target)
    {
        if (target == null)
            throw new Exception("Load the item mod first.");

        var item = new Item(target.Find<ModItem>("Sword").Type);
        if (item.UseSound is not { } sound || sound.SoundPath != SoundID.Item1.SoundPath)
            throw new Exception("Expected the vanilla swing sound.");
        return new { sound.SoundPath };
    }
}

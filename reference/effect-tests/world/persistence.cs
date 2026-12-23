using System;
using Terraria;
using Terraria.ModLoader;

namespace LabEffect;

// Replace this vanilla progress flag with the state the mod must save.
public sealed class PersistenceTest : IWorldTest
{
    public object Run(Mod target, bool reloaded)
    {
        if (!reloaded) NPC.downedBoss1 = true;
        if (!NPC.downedBoss1) throw new Exception("The boss milestone did not persist.");
        return new { reloaded, NPC.downedBoss1 };
    }
}

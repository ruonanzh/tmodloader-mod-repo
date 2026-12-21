#nullable enable
using System;
using System.Collections.Generic;
using System.Linq;
using Terraria.GameContent.Generation;
using Terraria.ModLoader;
using Terraria.WorldBuilding;

namespace LabEffect;

public sealed class WorldGenerationTest : IEffectTest
{
    public object Run(Mod? target)
    {
        if (target == null)
            throw new Exception("Load the mod containing StoneSeams.");

        var system = target.Find<ModSystem>("StoneSeams");
        var terrain = StubPass("Terrain", 5);
        var anchor = StubPass("Shinies", 2);
        var cleanup = StubPass("Final Cleanup", 3);
        var tasks = new List<GenPass> { terrain, anchor, cleanup };
        double weight = 10;
        system.ModifyWorldGenTasks(tasks, ref weight);

        if (tasks.Count != 4 || tasks[0] != terrain || tasks[1] != anchor ||
            tasks[2].Name != "Clay Seam" || !tasks[2].Enabled || tasks[3] != cleanup)
            throw new Exception("Expected one enabled Clay Seam after Shinies with the other passes unchanged.");
        if (tasks[2].Weight != 1 || weight != tasks.Sum(pass => pass.Weight))
            throw new Exception("The generation weight must include the new pass.");

        var missingAnchor = new List<GenPass> { terrain, cleanup };
        double missingWeight = 8;
        system.ModifyWorldGenTasks(missingAnchor, ref missingWeight);
        if (!missingAnchor.SequenceEqual(new[] { terrain, cleanup }) || missingWeight != 8)
            throw new Exception("An absent anchor should leave the pass list and weight intact.");

        var disabled = StubPass("Shinies", 2);
        disabled.Disable();
        var disabledAnchor = new List<GenPass> { terrain, disabled, cleanup };
        double disabledWeight = 10;
        system.ModifyWorldGenTasks(disabledAnchor, ref disabledWeight);
        if (!disabledAnchor.SequenceEqual(new[] { terrain, disabled, cleanup }) ||
            disabled.Enabled || disabledWeight != 10)
            throw new Exception("A disabled anchor should stay disabled and keep the list and weight intact.");

        return new { passes = tasks.Select(pass => pass.Name).ToArray(), weight, missingWeight, disabledWeight };
    }

    private static GenPass StubPass(string name, double weight) =>
        new PassLegacy(name, (_, _) => { }, weight);
}

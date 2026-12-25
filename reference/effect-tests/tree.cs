#nullable enable
using System;
using Terraria.ID;
using Terraria.ModLoader;

namespace LabEffect;

// Adapt the tree, soil, sapling and wood to the player's request.
public sealed class TreeTest : IEffectTest
{
    public object Run(Mod? target)
    {
        int soil = target!.Find<ModTile>("CrystalGrass").Type;
        var tree = PlantLoader.Get<ModTree>(TileID.Trees, soil);
        if (tree == null || tree.GetType().Name != "CrystalTree")
            throw new Exception("Check the tree registered for this soil.");
        int style = 0;
        int sapling = tree.SaplingGrowthType(ref style);
        int wood = tree.DropWood();
        if (sapling != TileID.Saplings || style != 0 || wood != ItemID.Wood)
            throw new Exception("Check the sapling and wood.");
        return new { soil, sapling, style, wood };
    }
}

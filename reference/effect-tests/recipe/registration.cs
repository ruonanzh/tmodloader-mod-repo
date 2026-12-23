using System;
using System.Linq;
using Terraria;
using Terraria.ID;
using Terraria.ModLoader;

namespace LabEffect;

public sealed class RegistrationTest : IEffectTest
{
    public object Run(Mod target)
    {
        var clay = Main.recipe.Take(Recipe.numRecipes)
            .Where(r => !r.Disabled && r.createItem.type == ItemID.ClayBlock);
        if (target == null) return new { vanilla = clay.Count() };

        var recipes = clay.Where(r => r.Mod == target).ToArray();
        if (recipes.Length != 1) throw new Exception($"Expected one clay recipe, got {recipes.Length}.");
        var recipe = recipes.Single();
        var ingredient = recipe.requiredItem.Single();
        if (ingredient.type != ItemID.DirtBlock || ingredient.stack != 7 ||
            recipe.createItem.stack != 1 || recipe.acceptedGroups.Any() ||
            recipe.requiredTile.Any() || recipe.Conditions.Any())
            throw new Exception("Expected seven Dirt Blocks for one Clay Block without a station or condition.");
        return new { input = ingredient.stack, output = recipe.createItem.stack };
    }
}

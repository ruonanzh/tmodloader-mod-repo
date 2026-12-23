using System;
using System.Linq;
using Terraria;
using Terraria.ID;
using Terraria.ModLoader;

namespace LabEffect;

public sealed class CraftTest : IEffectTest
{
    public object Run(Mod target)
    {
        int product = target.Find<ModItem>("StarElixir").Type;
        var recipe = Main.recipe.Take(Recipe.numRecipes)
            .Single(r => r.Mod == target && r.createItem.type == product);
        object TryCraft(int count, bool atStation)
        {
            var player = new Player { whoAmI = Main.myPlayer };
            Main.player[Main.myPlayer] = player;
            Main.mouseItem = new Item();
            player.inventory[0] = new Item(ItemID.FallenStar, count);
            player.adjTile[TileID.Bottles] = atStation;
            Recipe.FindRecipes();
            bool available = Main.availableRecipe.Take(Main.numAvailableRecipes)
                .Any(i => Main.recipe[i] == recipe);
            bool expected = atStation && count >= 5;
            if (available != expected)
                throw new Exception($"Unexpected availability with {count} stars, station={atStation}.");
            if (available) Main.CraftItem(recipe);
            int Total(int type) => player.inventory.Append(Main.mouseItem)
                .Where(i => i.type == type).Sum(i => i.stack);
            int left = Total(ItemID.FallenStar);
            int made = Total(product);
            if (left != count - (expected ? 5 : 0) || made != (expected ? 1 : 0))
                throw new Exception($"With {count} stars, got {made} potions and {left} stars.");
            return new { count, atStation, available, left, made };
        }
        return new[] { TryCraft(4, true), TryCraft(5, false), TryCraft(5, true), TryCraft(6, true) };
    }
}

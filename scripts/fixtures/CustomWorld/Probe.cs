using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using Terraria;
using Terraria.DataStructures;
using Terraria.GameContent.Tile_Entities;
using Terraria.ID;
using Terraria.ModLoader;
using Terraria.ModLoader.IO;

namespace MyMod;

public sealed class Probe : ModSystem
{
    public override void PostWorldLoad()
    {
        string path = Environment.GetEnvironmentVariable("TERRA_CUSTOM_WORLD");
        if (path == null || !Main.dedServ) return;
        try
        {
            var items = Main.chest[Chest.FindChest(100, 50)].item;
            var entities = TileEntity.ByPosition;
            var rack = (TEWeaponsRack)entities[new Point16(108, 50)];
            var dish = (TEFoodPlatter)entities[new Point16(115, 50)];
            if (items[2].headSlot <= 0)
                throw new Exception("Expected equippable armor");
            int cells = 0;
            int Energy(int x)
            {
                for (int dx = 0; dx < 2; dx++)
                for (int dy = 0; dy < 2; dy++)
                {
                    var tile = Main.tile[x + dx, 50 + dy];
                    if (TileLoader.GetTile(tile.TileType)?.FullName == "MyMod/CrystalAltar" &&
                        tile.TileFrameX == 18 * dx && tile.TileFrameY == 18 * dy) cells++;
                }
                var data = new TagCompound();
                entities[new Point16(x, 50)].SaveData(data);
                return data.GetInt("energy");
            }
            var result = new {
                chest = items.Skip(1).Take(2).Select(i => i.ModItem?.Name).ToArray(),
                torches = items[0].stack,
                rack = rack.item.ModItem?.Name,
                plate = dish.item.ModItem?.Name,
                food = TEFoodPlatter.FitsFoodPlatter(dish.item),
                heal = dish.item.healLife,
                wall = WallLoader.GetWall(Main.tile[120, 50].WallType)?.Name,
                energy = new[] { Energy(120), Energy(126) },
                cells
            };
            File.WriteAllText(path, JsonSerializer.Serialize(result));
            Environment.Exit(0);
        }
        catch (Exception error)
        {
            Console.Error.WriteLine(error);
            Environment.Exit(42);
        }
    }
}

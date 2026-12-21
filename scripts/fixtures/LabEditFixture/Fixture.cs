using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using Terraria;
using Terraria.DataStructures;
using Terraria.ID;
using Terraria.ModLoader;
using Terraria.ModLoader.IO;

namespace LabEditFixture;

public sealed class LabEditFixture : Mod { }

public sealed class FixtureTile : ModTile
{
    public override string Texture => "Terraria/Images/Tiles_1";
    public override void SetStaticDefaults() => Main.tileSolid[Type] = true;
}

public sealed class FixtureItem : ModItem
{
    public override string Texture => "Terraria/Images/Item_181";
    public int Level;

    public override void SetDefaults() => Item.maxStack = 99;
    public override void SaveData(TagCompound tag) => tag["level"] = Level;
    public override void LoadData(TagCompound tag) => Level = tag.GetInt("level");
}

public sealed class FixtureEntity : ModTileEntity
{
    public int Charge;

    public override bool IsTileValidForEntity(int x, int y) =>
        Main.tile[x, y].HasTile && Main.tile[x, y].TileType == ModContent.TileType<FixtureTile>();
    public override void SaveData(TagCompound tag) => tag["charge"] = Charge;
    public override void LoadData(TagCompound tag) => Charge = tag.GetInt("charge");
}

public sealed class FixtureSystem : ModSystem
{
    private int progress;

    public override void PostWorldGen()
    {
        if (!Main.dedServ || Environment.GetEnvironmentVariable("TERRA_WORLD_EDIT_FIXTURE") != "seed") return;
        for (int x = 150; x < 170; x++)
        for (int y = 150; y < 170; y++)
        {
            Tile tile = Main.tile[x, y];
            tile.ClearEverything();
            tile.WallType = WallID.Stone;
        }

        Tile wired = Main.tile[154, 154];
        wired.HasTile = true;
        wired.TileType = TileID.Dirt;
        wired.RedWire = true;
        Tile painted = Main.tile[152, 152];
        painted.HasTile = true;
        painted.TileType = TileID.Dirt;
        painted.TileColor = 3;
        Tile modded = Main.tile[164, 154];
        modded.HasTile = true;
        modded.TileType = (ushort)ModContent.TileType<FixtureTile>();
        int id = ModContent.GetInstance<FixtureEntity>().Place(164, 154);
        ((FixtureEntity)TileEntity.ByID[id]).Charge = 421;
        for (int x = 159; x < 161; x++)
        for (int y = 154; y < 157; y++)
        {
            Tile tile = Main.tile[x, y];
            tile.HasTile = true;
            tile.TileType = y == 156 ? TileID.Stone : TileID.Containers;
            tile.TileFrameX = (short)((x - 159) * 18);
            tile.TileFrameY = (short)((y - 154) * 18);
        }
        for (int x = 166; x < 168; x++)
        for (int y = 154; y < 156; y++)
        {
            Tile tile = Main.tile[x, y];
            tile.HasTile = true;
            tile.TileType = TileID.Signs;
            tile.TileFrameX = (short)((x - 166) * 18);
            tile.TileFrameY = (short)((y - 154) * 18);
            Tile support = Main.tile[x, 156];
            support.HasTile = true;
            support.TileType = TileID.Stone;
        }
        Sign.TextSign(Sign.ReadSign(166, 154), "Fixture sign");
        int chest = Chest.CreateChest(159, 154);
        Main.chest[chest].item[38] = new Item(ModContent.ItemType<FixtureItem>(), 7);
        ((FixtureItem)Main.chest[chest].item[38].ModItem).Level = 73;
        progress = 817;
    }

    public override void PostWorldLoad()
    {
        if (Main.dedServ && Environment.GetEnvironmentVariable("TERRA_WORLD_EDIT_FIXTURE") == "seed")
            Environment.Exit(0);
        string report = Environment.GetEnvironmentVariable("TERRA_WORLD_EDIT_CHECK");
        if (!Main.dedServ || string.IsNullOrEmpty(report)) return;
        Tile Cell(int x, int y) => Main.tile[x, y];
        var chest = Main.chest.Single(c => c != null && c.x == 159 && c.y == 154);
        var item = chest.item[38];
        File.WriteAllText(report, JsonSerializer.Serialize(new
        {
            progress,
            chest = new { item.stack, level = ((FixtureItem)item.ModItem).Level, name = item.ModItem.FullName },
            charge = ((FixtureEntity)TileEntity.ByPosition[new Point16(164, 154)]).Charge,
            type = TileLoader.GetTile(Cell(164, 154).TileType)?.FullName,
            cleared = !Cell(154, 154).HasTile,
            wire = Cell(154, 154).RedWire,
            stone = Cell(152, 152).TileType,
            paint = Cell(152, 152).TileColor,
            wall = Cell(154, 154).WallType,
            liquid = Cell(156, 152).LiquidType,
            amount = Cell(156, 152).LiquidAmount
        }));
        Environment.Exit(0);
    }

    public override void SaveWorldData(TagCompound tag) => tag["progress"] = progress;
    public override void LoadWorldData(TagCompound tag) => progress = tag.GetInt("progress");
}

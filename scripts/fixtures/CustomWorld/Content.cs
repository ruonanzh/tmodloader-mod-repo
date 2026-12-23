using Microsoft.Xna.Framework;
using Terraria;
using Terraria.DataStructures;
using Terraria.ID;
using Terraria.ModLoader;
using Terraria.ModLoader.IO;
using Terraria.ObjectData;

namespace MyMod;

public sealed class MyMod : Mod { }

public sealed class SunSword : ModItem
{
    public override string Texture => $"Terraria/Images/Item_{ItemID.GoldBroadsword}";
    public override void SetDefaults() => Item.CloneDefaults(ItemID.GoldBroadsword);
}

public sealed class SunHelm : ModItem
{
    public override string Texture => $"Terraria/Images/Item_{ItemID.CrimsonHelmet}";
    public override void SetDefaults() => Item.CloneDefaults(ItemID.CrimsonHelmet);
}

public sealed class StarCake : ModItem
{
    public override string Texture => $"Terraria/Images/Item_{ItemID.PumpkinPie}";
    public override void SetStaticDefaults()
    {
        ItemID.Sets.IsFood[Type] = true;
        Main.RegisterItemAnimation(Type, new DrawAnimationVertical(int.MaxValue, 3));
    }
    public override void SetDefaults()
    {
        Item.DefaultToFood(28, 22, BuffID.WellFed, 3600);
        Item.healLife = 35;
    }
}

public sealed class CrystalWall : ModWall
{
    public override string Texture => "Terraria/Images/Wall_25";
    public override void SetStaticDefaults() => AddMapEntry(new Color(78, 128, 181));
}

public sealed class CrystalAltar : ModTile
{
    public override string Texture => $"Terraria/Images/Tiles_{TileID.CrystalBall}";
    public override void SetStaticDefaults()
    {
        Main.tileFrameImportant[Type] = true;
        TileObjectData.newTile.CopyFrom(TileObjectData.GetTileData(TileID.CrystalBall, 0));
        TileObjectData.addTile(Type);
        AddMapEntry(new Color(125, 225, 250));
    }
}

public sealed class AltarEntity : ModTileEntity
{
    public int Energy;
    public override bool IsTileValidForEntity(int x, int y) =>
        Main.tile[x, y].HasTile && Main.tile[x, y].TileType == ModContent.TileType<CrystalAltar>();
    public override void SaveData(TagCompound tag) => tag["energy"] = Energy;
    public override void LoadData(TagCompound tag) => Energy = tag.GetInt("energy");
}

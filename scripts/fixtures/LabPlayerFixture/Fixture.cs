using Terraria.ModLoader;

namespace LabPlayerFixture;

public sealed class FixtureItem : ModItem
{
    public override string Texture => "Terraria/Images/Item_8";

    public override void SetDefaults()
    {
        Item.width = 16;
        Item.height = 16;
        Item.maxStack = 99;
    }
}

public sealed class FixtureBuff : ModBuff
{
    public override string Texture => "Terraria/Images/Buff_2";
}

public sealed class FixturePlayer : ModPlayer
{
    private int level;
    private string label = "";

    public override void SaveData(Terraria.ModLoader.IO.TagCompound tag)
    {
        if (level != 0)
            tag["nested"] = new Terraria.ModLoader.IO.TagCompound
            {
                ["level"] = level,
                ["label"] = label,
            };
    }

    public override void LoadData(Terraria.ModLoader.IO.TagCompound tag)
    {
        var nested = tag.GetCompound("nested");
        level = nested.GetInt("level");
        label = nested.GetString("label");
    }
}

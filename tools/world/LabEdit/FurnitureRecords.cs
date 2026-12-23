using System.Text.Json.Serialization;
using Terraria.ID;

// Shared by LabEdit and the vanilla game table exporter.
internal sealed record FurnitureRecord(
    string kind,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] int? type = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string name = null)
{
    private static readonly FurnitureRecord[] ByTile = new FurnitureRecord[TileID.Count];

    static FurnitureRecord()
    {
        ByTile[TileID.Containers] = ByTile[TileID.Containers2] = ByTile[TileID.Dressers] = new("Chest");
        ByTile[TileID.Signs] = ByTile[TileID.Tombstones] =
            ByTile[TileID.AnnouncementBox] = ByTile[TileID.TatteredWoodSign] = new("Sign");

        // Vanilla TileEntitiesManager.RegisterAll order in the WLD format.
        ByTile[TileID.TargetDummy] = new("TileEntity", 0, "TETrainingDummy");
        ByTile[TileID.ItemFrame] = new("TileEntity", 1, "TEItemFrame");
        ByTile[TileID.LogicSensor] = new("TileEntity", 2, "TELogicSensor");
        ByTile[TileID.DisplayDoll] = new("TileEntity", 3, "TEDisplayDoll");
        ByTile[TileID.WeaponsRack2] = new("TileEntity", 4, "TEWeaponsRack");
        ByTile[TileID.HatRack] = new("TileEntity", 5, "TEHatRack");
        ByTile[TileID.FoodPlatter] = new("TileEntity", 6, "TEFoodPlatter");
        ByTile[TileID.TeleportationPylon] = new("TileEntity", 7, "TETeleportationPylon");
    }

    public static FurnitureRecord ForTile(int id) => id < ByTile.Length ? ByTile[id] : null;
}

#nullable enable
using System;
using System.Linq;
using Terraria;
using Terraria.ID;
using Terraria.ModLoader;
using Terraria.ObjectData;

namespace LabEffect;

public sealed class TileTest : IEffectTest
{
    public object Run(Mod? target)
    {
        if (target == null)
            throw new Exception("Load the mod containing TrailWorkbench and TrailWorkbenchItem.");

        var tile = target.Find<ModTile>("TrailWorkbench");
        var item = target.Find<ModItem>("TrailWorkbenchItem").Item;
        if (item.createTile != tile.Type || item.placeStyle != 0 || !item.consumable)
            throw new Exception("The placing item must consume one item to place workbench style 0.");
        if (!Main.tileFrameImportant[tile.Type] || !Main.tileTable[tile.Type])
            throw new Exception("The workbench must register as frame-important furniture and a table.");

        var placement = TileObjectData.GetTileData(tile.Type, item.placeStyle);
        if (placement == null || placement.Width != 2 || placement.Height != 1)
            throw new Exception("Expected a two-by-one placement footprint.");
        if (placement.AnchorBottom.tileCount != 2 || placement.Origin.X != 0 || placement.Origin.Y != 0)
            throw new Exception("Expected support under both cells and an origin at the left cell.");
        if (!tile.AdjTiles.Contains(TileID.WorkBenches))
            throw new Exception("The tile must count as a vanilla workbench for nearby crafting.");

        int drop = TileLoader.GetItemDropFromTypeAndStyle(tile.Type, item.placeStyle);
        if (drop != item.type)
            throw new Exception($"Expected the placing item ({item.type}) to drop. Got {drop}.");

        return new { tile = tile.Type, item = item.type, item.placeStyle, placement.Width, placement.Height, drop };
    }
}

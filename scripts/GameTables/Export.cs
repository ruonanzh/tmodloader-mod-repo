using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Collections.Generic;
using Terraria;
using Terraria.ID;
using Terraria.Localization;
using Terraria.ModLoader;

namespace GameTables;

public sealed class GameTables : Mod { }

public sealed class Export : ModSystem
{
    public override void PostSetupRecipes()
    {
        var root = Environment.GetEnvironmentVariable("TERRA_TABLE_ROOT");
        if (!Main.dedServ || string.IsNullOrEmpty(root)) return;
        try
        {
            var target = Environment.GetEnvironmentVariable("TERRA_TABLE_MOD");
            var expected = new[] { "GameTables", "ModLoader", target }.Where(n => !string.IsNullOrEmpty(n)).OrderBy(n => n);
            var loaded = Terraria.ModLoader.ModLoader.Mods.Select(m => m.Name).OrderBy(n => n).ToArray();
            if (!loaded.SequenceEqual(expected) ||
                Path.GetFullPath(Terraria.Program.SavePath) != root ||
                Path.GetFullPath(Terraria.ModLoader.ModLoader.ModPath) != Path.Combine(root, "Mods"))
                throw new InvalidOperationException("Unexpected table export environment.");

            if (!string.IsNullOrEmpty(target))
            {
                var mod = Terraria.ModLoader.ModLoader.Mods.Single(m => m.Name == target);
                var objects = TileObjects.Export(mod);
                File.WriteAllText(Path.Combine(root, "tables.json"), JsonSerializer.Serialize(new { tileObjects = objects }));
                Environment.Exit(0);
                return;
            }

            // Capture values before changing the language. LocalizedText objects change in place.
            object Names(string culture)
            {
                LanguageManager.Instance.SetLanguage(culture);
                if (LanguageManager.Instance.ActiveCulture.Name != culture)
                    throw new InvalidOperationException("Missing language " + culture);
                return new {
                    map = Language.FindAll((key, value) => key.StartsWith("MapObject.", StringComparison.Ordinal))
                        .ToDictionary(text => text.Key, text => text.Value),
                    items = Enumerable.Range(1, ItemID.Count - 1).ToDictionary(id => id, id => Lang.GetItemNameValue(id)),
                    npcs = NpcIds().ToDictionary(id => id, id => Lang.GetNPCNameValue(id)),
                    buffs = Enumerable.Range(1, BuffID.Count - 1).ToDictionary(id => id, id => Lang.GetBuffName(id)),
                    projectiles = Enumerable.Range(1, ProjectileID.Count - 1).ToDictionary(id => id, id => Lang.GetProjectileName(id)?.Value)
                };
            }

            var items = Enumerable.Range(1, ItemID.Count - 1).Select(id => {
                var i = ContentSamples.ItemsByType[id];
                return new {
                    id, key = ItemID.Search.GetName(id), i.maxStack, i.value, i.rare, i.width, i.height,
                    i.material, pickup = ItemID.Sets.IsAPickup[id], food = ItemID.Sets.IsFood[id],
                    i.consumable, i.healLife, i.healMana, i.buffType, i.buffTime,
                    i.damage, damageClass = i.DamageType.Name, i.defense, i.useStyle, i.useTime,
                    i.useAnimation, i.mana, i.shoot, i.ammo, i.useAmmo, i.pick, i.axe, i.hammer,
                    i.createTile, i.createWall, i.accessory, i.vanity, i.headSlot, i.bodySlot,
                    i.legSlot, i.wingSlot, i.mountType, i.dye, i.hairDye, i.placeStyle, deprecated = ItemID.Sets.Deprecated[id],
                    animationFrameCount = Main.itemAnimations[id]?.FrameCount ?? 1,
                    accessorySlots = new {
                        i.handOnSlot, i.handOffSlot, i.backSlot, i.frontSlot, i.shoeSlot, i.waistSlot,
                        i.shieldSlot, i.neckSlot, i.faceSlot, i.balloonSlot, i.beardSlot
                    }
                };
            }).ToArray();
            var npcs = NpcIds().Select(id => {
                var n = ContentSamples.NpcsByNetId[id];
                return new {
                    id, key = NPCID.Search.GetName(id), n.type, n.friendly, n.townNPC,
                    critter = n.CountsAsACritter, n.boss, countsAsBoss = NPCID.Sets.ShouldBeCountedAsBoss[n.type],
                    n.lifeMax, n.damage, n.defense, n.aiStyle, n.width, n.height, n.knockBackResist, n.catchItem,
                    npcFrameCount = Main.npcFrameCount[n.type]
                };
            }).ToArray();
            var projectiles = Enumerable.Range(1, ProjectileID.Count - 1).Select(id => {
                // Some projectiles randomize their dimensions during SetDefaults.
                var p = ContentSamples.ProjectilesByType[id];
                return new { id, key = ProjectileID.Search.GetName(id), p.friendly, p.hostile,
                    p.aiStyle, p.penetrate, p.timeLeft, p.tileCollide, projFrames = Main.projFrames[id] };
            }).ToArray();
            var recipes = Main.recipe.Take(Recipe.numRecipes).Where(r => r.Mod == null).Select(r => new {
                id = r.RecipeIndex, output = r.createItem.type, quantity = r.createItem.stack,
                ingredients = r.requiredItem.Select(i => new { id = i.type, quantity = i.stack }).ToArray(),
                stations = r.requiredTile.ToArray(), groups = r.acceptedGroups.ToArray(),
                conditions = r.Conditions.Select(c => c.Description.Key).ToArray(),
                disabled = r.Disabled, decraftDisabled = r.DecraftDisabled
            }).ToArray();
            var groups = RecipeGroup.recipeGroups.OrderBy(kv => kv.Key).Select(kv => new {
                id = kv.Key, key = string.Join("|", RecipeGroup.recipeGroupIDs.Where(x => x.Value == kv.Key)
                    .Select(x => x.Key).OrderBy(x => x, StringComparer.Ordinal)),
                representative = kv.Value.IconicItemId, members = kv.Value.ValidItems.OrderBy(id => id).ToArray()
            }).ToArray();
            var buffs = Enumerable.Range(1, BuffID.Count - 1).Select(id => new {
                id, key = BuffID.Search.GetName(id), debuff = Main.debuff[id], pet = Main.vanityPet[id], lightPet = Main.lightPet[id]
            }).ToArray();
            var tiles = Enumerable.Range(0, TileID.Count).Select(id => new {
                id, key = TileID.Search.GetName(id), solid = Main.tileSolid[id], frameImportant = Main.tileFrameImportant[id]
            }).ToArray();
            var walls = Enumerable.Range(1, WallID.Count - 1).Select(id => new {
                id, key = WallID.Search.GetName(id), housing = Main.wallHouse[id]
            }).ToArray();
            var tileObjects = TileObjects.Export(items.Select(i => ((int)i.createTile, (int)i.placeStyle)));
            var data = new { game = Main.versionNumber, hairCount = HairID.Count, items, npcs, recipes, groups, projectiles, buffs, tiles, walls,
                tileObjects, tracks = WorldFrames.Tracks(), terrainFrames = WorldFrames.Export(tileObjects),
                en = Names("en-US"), zh = Names("zh-Hans") };
            File.WriteAllText(Path.Combine(root, "tables.json"), JsonSerializer.Serialize(data));
            Environment.Exit(0);
        }
        catch (Exception e)
        {
            Console.Error.WriteLine(e);
            Environment.Exit(42);
        }
    }

    static IEnumerable<int> NpcIds() => ContentSamples.NpcsByNetId.Keys
        .Where(id => id != 0 && id > NPCID.NegativeIDCount && id < NPCID.Count).OrderBy(id => id);
}

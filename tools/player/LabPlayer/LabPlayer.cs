using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Text.Json;
using Microsoft.Xna.Framework;
using Terraria;
using Terraria.ID;
using Terraria.IO;
using Terraria.ModLoader;
using Terraria.ModLoader.IO;

namespace LabPlayer;

public sealed class LabPlayer : Mod { }

public sealed class PlayerPresetSystem : ModSystem
{
    public override void PostSetupRecipes()
    {
        var root = Environment.GetEnvironmentVariable("TML_PLAYER_ROOT");
        var request = Environment.GetEnvironmentVariable("TML_PLAYER_REQUEST");
        var result = Environment.GetEnvironmentVariable("TML_PLAYER_RESULT");
        if (!Main.dedServ || root == null || Terraria.Program.SavePath != root ||
            !Path.IsPathFullyQualified(request ?? "") || !Path.IsPathFullyQualified(result ?? ""))
            return;

        var timer = Stopwatch.StartNew();
        object response;
        try
        {
            using var document = JsonDocument.Parse(File.ReadAllText(request));
            var observed = Generate(document.RootElement, root);
            response = new { ok = true, nativeMs = timer.Elapsed.TotalMilliseconds, observed };
        }
        catch (Exception error)
        {
            response = new { ok = false, nativeMs = timer.Elapsed.TotalMilliseconds, error = error.GetBaseException().Message };
        }

        File.WriteAllText(result, JsonSerializer.Serialize(response));
        Environment.Exit(0);
    }

    private static Dictionary<string, object> Generate(JsonElement request, string root)
    {
        string path = RequiredString(request, "outputPath");
        if (!Path.IsPathFullyQualified(path) || Path.GetExtension(path) != ".plr" ||
            Path.GetDirectoryName(Path.GetFullPath(path)) != root)
            throw new ArgumentException("Expected a .plr output directly inside the isolated save root.");
        var player = new Player { name = RequiredString(request, "name") };
        RejectUnknownFields(request, new[]
        {
            "outputPath", "targetMod", "name", "life", "maxLife", "mana", "maxMana", "difficulty",
            "hair", "skinVariant", "anglerQuestsFinished", "upgrades", "buffs", "research", "modData"
        }.Concat(ColorFields).Concat(ItemGroups(player).Select(group => group.Item1)));
        string companion = Path.ChangeExtension(path, ".tplr");
        if (File.Exists(path) || File.Exists(companion))
            throw new IOException("Player output already exists.");

        player.difficulty = (byte)ReadInt(request, "difficulty", 0, 3, 0);
        var targetMod = OptionalString(request, "targetMod");
        if (targetMod != null && (targetMod == nameof(LabPlayer) || !ModLoader.TryGetMod(targetMod, out _)))
            throw new ArgumentException($"Target mod is not loaded: {targetMod}.");
        var maxLife = ReadInt(request, "maxLife", 100, 500, 100);
        var maxMana = ReadInt(request, "maxMana", 20, 200, 20);
        if ((maxLife <= 400 ? (maxLife - 100) % 20 : (maxLife - 400) % 5) != 0)
            throw new ArgumentException("maxLife must be reachable by Life Crystals and Life Fruit.");
        if ((maxMana - 20) % 20 != 0)
            throw new ArgumentException("maxMana must be reachable by Mana Crystals.");
        player.ConsumedLifeCrystals = (Math.Min(maxLife, 400) - 100) / 20;
        player.ConsumedLifeFruit = Math.Max(0, maxLife - 400) / 5;
        player.ConsumedManaCrystals = (maxMana - 20) / 20;
        player.statLifeMax = maxLife;
        player.statManaMax = maxMana;
        player.statLife = ReadInt(request, "life", 1, maxLife, maxLife);
        player.statMana = ReadInt(request, "mana", 0, maxMana, maxMana);
        player.hair = ReadInt(request, "hair", 0, HairID.Count - 1, player.hair);
        player.skinVariant = ReadInt(request, "skinVariant", 0, PlayerVariantID.Count - 1, player.skinVariant);
        player.anglerQuestsFinished = ReadInt(request, "anglerQuestsFinished", 0, int.MaxValue, 0);

        foreach (var (key, field) in Colors())
            if (request.TryGetProperty(key, out var value))
                field.SetValue(player, ParseColor(value.GetString()));

        if (request.TryGetProperty("upgrades", out var upgrades))
        {
            foreach (var property in upgrades.EnumerateObject())
            {
                if (!UpgradeFields.Contains(property.Name))
                    throw new ArgumentException($"Unknown upgrade: {property.Name}.");
                typeof(Player).GetField(property.Name).SetValue(player, property.Value.GetBoolean());
            }
        }

        foreach (var (key, slots) in ItemGroups(player))
            ApplyItems(slots, Entries(request, key), key);
        ApplyBuffs(player, Entries(request, "buffs"));
        var researchIds = ApplyResearch(player, Entries(request, "research"));
        var modPlayers = ApplyModData(player, Entries(request, "modData"));
        var expected = Snapshot(player, researchIds);
        var staging = Directory.CreateDirectory(Path.Combine(root, ".player-" + Guid.NewGuid().ToString("N")));
        try
        {
            string stagedPlayer = Path.Combine(staging.FullName, Path.GetFileName(path));
            string stagedCompanion = Path.ChangeExtension(stagedPlayer, ".tplr");
            var file = new PlayerFileData(stagedPlayer, false)
            {
                Player = player,
                Metadata = FileMetadata.FromCurrentSettings(FileType.Player)
            };
            var save = typeof(Player).GetMethod("InternalSavePlayerFile", BindingFlags.NonPublic | BindingFlags.Static)
                ?? throw new NotSupportedException("This tModLoader build does not expose the expected native save method.");
            save.Invoke(null, new object[] { file });

            var tags = TagIO.FromFile(stagedCompanion);
            var usedMods = tags.GetList<string>("usedMods").Where(name => name != nameof(LabPlayer)).ToList();
            if (targetMod != null && !usedMods.Contains(targetMod))
                throw new InvalidDataException($"Target mod missing from native usedMods: {targetMod}.");
            tags["usedMods"] = usedMods;
            using (var output = File.Create(stagedCompanion))
                TagIO.ToStream(tags, output);
            var savedModData = tags.GetList<TagCompound>("modData");

            var loaded = Player.LoadPlayer(stagedPlayer, false);
            if (loaded.Player == null || loaded.Player.loadStatus != 0 || loaded.customDataFail != null)
                throw new InvalidDataException("Native player reload failed.", loaded.customDataFail);
            var observed = Snapshot(loaded.Player, researchIds);

            foreach (var (key, value) in expected)
                if (JsonSerializer.Serialize(value) != JsonSerializer.Serialize(observed[key]))
                    throw new InvalidDataException($"Native player reload changed {key}.");
            observed["usedMods"] = usedMods;
            observed["modData"] = VerifyModData(loaded.Player, savedModData, modPlayers);

            File.Move(stagedCompanion, companion);
            try
            {
                File.Move(stagedPlayer, path);
            }
            catch
            {
                File.Delete(companion);
                throw;
            }
            return observed;
        }
        finally
        {
            staging.Delete(true);
        }
    }

    private static readonly string[] UpgradeFields =
    {
        "extraAccessory", "unlockedBiomeTorches", "ateArtisanBread", "usedAegisCrystal",
        "usedAegisFruit", "usedArcaneCrystal", "usedGalaxyPearl", "usedGummyWorm",
        "usedAmbrosia", "unlockedSuperCart"
    };

    private static readonly string[] ColorFields =
    {
        "hairColor", "skinColor", "eyeColor", "shirtColor", "underShirtColor", "pantsColor", "shoeColor"
    };

    private static IEnumerable<(string, FieldInfo)> Colors()
    {
        foreach (var key in ColorFields)
            yield return (key, typeof(Player).GetField(key));
    }

    private static Color ParseColor(string value)
    {
        if (value?.Length != 7 || value[0] != '#' ||
            !int.TryParse(value.AsSpan(1), NumberStyles.AllowHexSpecifier, CultureInfo.InvariantCulture, out int rgb))
            throw new ArgumentException("Colors must use #RRGGBB.");
        return new Color(rgb >> 16, (rgb >> 8) & 255, rgb & 255);
    }

    private static IEnumerable<(string, Item[])> ItemGroups(Player player)
    {
        yield return ("inventory", player.inventory);
        yield return ("armor", player.armor);
        yield return ("dye", player.dye);
        yield return ("miscEquips", player.miscEquips);
        yield return ("miscDyes", player.miscDyes);
        yield return ("bank", player.bank.item);
        yield return ("bank2", player.bank2.item);
        yield return ("bank3", player.bank3.item);
        yield return ("bank4", player.bank4.item);
    }

    private static void ApplyItems(Item[] slots, IEnumerable<JsonElement> entries, string group)
    {
        var seen = new HashSet<int>();
        // The player serializer stores inventory slots 0 through 57. Slot 58 is the cursor.
        int maxSlot = group == "inventory" ? 57 : slots.Length - 1;
        foreach (var entry in entries)
        {
            RejectUnknownFields(entry, new[] { "slot", "id", "mod", "name", "stack", "prefix", "favorited" });
            int slot = ReadInt(entry, "slot", 0, maxSlot);
            if (!seen.Add(slot))
                throw new ArgumentException($"Duplicate {group} slot: {slot}.");
            int id = ResolveContent<ModItem>(entry, ItemID.Count, item => item.Type);
            var item = slots[slot];
            item.SetDefaults(id);
            if (item.IsAir)
                throw new ArgumentException($"Invalid item: {id}.");
            item.stack = ReadInt(entry, "stack", 1, item.maxStack, 1);
            if (entry.TryGetProperty("favorited", out var favorited))
            {
                if (group != "inventory" && group != "bank4")
                    throw new ArgumentException("favorited is supported for inventory and bank4.");
                item.favorited = favorited.GetBoolean();
            }
            int prefix = ReadInt(entry, "prefix", 0, PrefixID.Count - 1, 0);
            if (prefix != 0 && (!item.Prefix(prefix) || item.prefix != prefix))
                throw new ArgumentException($"Item {id} does not accept prefix {prefix}.");
        }
    }

    private static void ApplyBuffs(Player player, IEnumerable<JsonElement> buffs)
    {
        int index = 0;
        var seen = new HashSet<int>();
        foreach (var entry in buffs)
        {
            RejectUnknownFields(entry, new[] { "slot", "id", "mod", "name", "time" });
            int slot = ReadInt(entry, "slot", 0, player.buffType.Length - 1, index++);
            if (slot >= player.buffType.Length || !seen.Add(slot))
                throw new ArgumentException($"Invalid or duplicate buff slot: {slot}.");
            int id = ResolveContent<ModBuff>(entry, BuffID.Count, buff => buff.Type);
            if (Main.buffNoSave[id])
                throw new ArgumentException($"Buff {id} cannot be saved.");
            player.buffType[slot] = id;
            player.buffTime[slot] = ReadInt(entry, "time", 1, int.MaxValue);
        }
    }

    private static List<int> ApplyResearch(Player player, IEnumerable<JsonElement> entries)
    {
        var ids = new List<int>();
        foreach (var entry in entries)
        {
            RejectUnknownFields(entry, new[] { "id", "mod", "name", "count" });
            if (player.difficulty != 3)
                throw new ArgumentException("Research requires Journey difficulty.");
            int id = ResolveContent<ModItem>(entry, ItemID.Count, item => item.Type);
            if (ids.Contains(id))
                throw new ArgumentException($"Duplicate research item: {id}.");
            int count = ReadInt(entry, "count", 1, 9999);
            player.creativeTracker.ItemSacrifices.RegisterItemSacrifice(id, count);
            if (player.creativeTracker.ItemSacrifices.GetSacrificeCount(id) != count)
                throw new ArgumentException($"Could not register research for item {id}.");
            ids.Add(id);
        }
        return ids;
    }

    private static int ResolveContent<T>(JsonElement entry, int vanillaCount, Func<T, int> getType)
        where T : ModType
    {
        if (entry.TryGetProperty("id", out _))
        {
            if (entry.TryGetProperty("mod", out _) || entry.TryGetProperty("name", out _))
                throw new ArgumentException("Use either id or mod and name.");
            return ReadInt(entry, "id", 1, vanillaCount - 1);
        }

        string mod = RequiredString(entry, "mod");
        string name = RequiredString(entry, "name");
        if (!ModContent.TryFind<T>(mod, name, out var content))
            throw new ArgumentException($"Content not loaded: {mod}/{name}.");
        return getType(content);
    }

    private static List<(ModPlayer, TagCompound)> ApplyModData(Player player, IEnumerable<JsonElement> entries)
    {
        var requested = new List<(ModPlayer, TagCompound)>();
        foreach (var entry in entries)
        {
            RejectUnknownFields(entry, new[] { "mod", "name", "data" });
            string mod = RequiredString(entry, "mod");
            string name = RequiredString(entry, "name");
            if (!ModContent.TryFind<ModPlayer>(mod, name, out var template))
                throw new ArgumentException($"ModPlayer not loaded: {mod}/{name}.");
            if (requested.Any(candidate => candidate.Item1 == template))
                throw new ArgumentException($"Duplicate ModPlayer: {mod}/{name}.");
            var tag = ReadTag(entry.GetProperty("data"));
            player.GetModPlayer(template).LoadData(tag);
            requested.Add((template, tag));
        }
        return requested;
    }

    private static TagCompound ReadTag(JsonElement value)
    {
        var tag = new TagCompound();
        foreach (var field in value.EnumerateObject())
        {
            tag[field.Name] = field.Value.ValueKind switch
            {
                JsonValueKind.Object => ReadTag(field.Value),
                JsonValueKind.String => field.Value.GetString(),
                JsonValueKind.True or JsonValueKind.False => field.Value.GetBoolean(),
                JsonValueKind.Number when field.Value.TryGetInt32(out int i) => i,
                JsonValueKind.Number => field.Value.GetDouble(),
                _ => throw new ArgumentException($"Unsupported TagCompound field: {field.Name}.")
            };
        }
        return tag;
    }

    private static object VerifyModData(Player player, IList<TagCompound> saved, List<(ModPlayer, TagCompound)> requested)
    {
        if (saved.Any(tag => tag.ContainsKey("error")))
            throw new InvalidDataException("A mod reported a native Player SaveData error.");

        var observed = new List<object>();
        foreach (var (template, expected) in requested)
        {
            string mod = template.Mod.Name;
            string name = template.Name;
            var onDisk = saved.SingleOrDefault(entry => entry.GetString("mod") == mod && entry.GetString("name") == name);
            var reloaded = new TagCompound();
            player.GetModPlayer(template).SaveData(reloaded);
            if (onDisk == null || !ContainsTag(onDisk.GetCompound("data"), expected) || !ContainsTag(reloaded, expected))
                throw new InvalidDataException($"Native player reload changed ModPlayer data for {mod}/{name}.");
            observed.Add(new { mod, name, data = TagView(expected) });
        }
        return observed;
    }

    private static bool ContainsTag(TagCompound actual, TagCompound expected) =>
        expected.All(pair => actual.ContainsKey(pair.Key) && (pair.Value is TagCompound sub
            ? ContainsTag(actual.GetCompound(pair.Key), sub)
            : Equals(actual[pair.Key], pair.Value)));

    private static Dictionary<string, object> TagView(TagCompound tag) =>
        tag.ToDictionary(pair => pair.Key, pair => pair.Value is TagCompound sub ? TagView(sub) : pair.Value);

    private static Dictionary<string, object> Snapshot(Player player, List<int> researchIds)
    {
        var result = new Dictionary<string, object>
        {
            ["name"] = player.name,
            ["life"] = player.statLife,
            ["maxLife"] = player.statLifeMax,
            ["mana"] = player.statMana,
            ["maxMana"] = player.statManaMax,
            ["difficulty"] = player.difficulty,
            ["hair"] = player.hair,
            ["skinVariant"] = player.skinVariant,
            ["anglerQuestsFinished"] = player.anglerQuestsFinished,
            ["upgrades"] = UpgradeFields.ToDictionary(key => key, key => (bool)typeof(Player).GetField(key).GetValue(player)),
            ["buffs"] = player.buffType.Select((id, slot) => new { id, time = player.buffTime[slot] })
                .Where(buff => buff.id != 0)
                .Select((buff, slot) =>
                {
                    var modBuff = ModContent.GetModBuff(buff.id);
                    return new { slot, buff.id, buff.time, mod = modBuff?.Mod.Name, name = modBuff?.Name };
                }).ToArray(),
            ["research"] = researchIds.Select(id =>
            {
                var modItem = ModContent.GetModItem(id);
                return new { id, count = player.creativeTracker.ItemSacrifices.GetSacrificeCount(id), mod = modItem?.Mod.Name, name = modItem?.Name };
            }).ToArray()
        };
        foreach (var (key, field) in Colors())
        {
            var color = (Color)field.GetValue(player);
            result[key] = $"#{color.R:X2}{color.G:X2}{color.B:X2}";
        }
        foreach (var (key, entries) in ItemGroups(player))
            result[key] = entries.Select((item, slot) => new
            {
                slot,
                id = item.type,
                item.stack,
                item.prefix,
                item.favorited,
                mod = item.ModItem?.Mod.Name,
                name = item.ModItem?.Name
            }).Where(item => item.id > 0 && item.stack > 0).ToArray();
        return result;
    }

    private static string RequiredString(JsonElement entry, string key) =>
        OptionalString(entry, key) ?? throw new ArgumentException($"Expected a non-empty {key}.");

    private static string OptionalString(JsonElement entry, string key) =>
        entry.TryGetProperty(key, out var value) && value.GetString() is { Length: > 0 } text ? text : null;

    private static IEnumerable<JsonElement> Entries(JsonElement entry, string key) =>
        entry.TryGetProperty(key, out var items) ? items.EnumerateArray() : Enumerable.Empty<JsonElement>();

    private static void RejectUnknownFields(JsonElement entry, IEnumerable<string> allowed)
    {
        var seen = new HashSet<string>();
        foreach (var field in entry.EnumerateObject())
        {
            if (!allowed.Contains(field.Name))
                throw new ArgumentException($"Unknown player preset field: {field.Name}.");
            if (!seen.Add(field.Name))
                throw new ArgumentException($"Duplicate player preset field: {field.Name}.");
        }
    }

    private static int ReadInt(JsonElement entry, string key, int min, int max, int? fallback = null)
    {
        if (!entry.TryGetProperty(key, out var value) && fallback.HasValue)
            return fallback.Value;
        if (value.ValueKind != JsonValueKind.Number || !value.TryGetInt32(out int number) || number < min || number > max)
            throw new ArgumentException($"{key} must be an integer between {min} and {max}.");
        return number;
    }
}

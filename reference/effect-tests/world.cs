#nullable enable
using System;
using System.IO;
using Terraria;
using Terraria.ID;
using Terraria.ModLoader;
using Terraria.ModLoader.IO;

namespace LabEffect;

public sealed class WorldTest : IEffectTest
{
    private const string ProgressKey = "DemonEyesDefeated";

    public object Run(Mod? target)
    {
        if (target == null)
            throw new Exception("Load the mod containing NightWatchSystem and NightWatchKills.");

        var system = target.Find<ModSystem>("NightWatchSystem");
        var kills = target.Find<GlobalNPC>("NightWatchKills");
        var demonEye = new NPC { netID = NPCID.DemonEye };
        int previousNetMode = Main.netMode;
        try
        {
            system.ClearWorld();
            Main.netMode = NetmodeID.MultiplayerClient;
            kills.OnKill(demonEye);
            RequireProgress(system, 0);

            Main.netMode = NetmodeID.SinglePlayer;
            kills.OnKill(new NPC { netID = NPCID.Zombie });
            RequireProgress(system, 0);
            kills.OnKill(demonEye);
            RequireProgress(system, 1);
            kills.OnKill(demonEye);
            RequireProgress(system, 2);
            kills.OnKill(demonEye);
            kills.OnKill(demonEye);
            TagCompound saved = RequireProgress(system, 3);

            system.ClearWorld();
            RequireProgress(system, 0);
            system.LoadWorldData(saved);
            RequireProgress(system, 3);
            system.LoadWorldData(new TagCompound());
            RequireProgress(system, 0);

            system.LoadWorldData(saved);
            using var stream = new MemoryStream();
            using var writer = new BinaryWriter(stream);
            Main.netMode = NetmodeID.Server;
            system.NetSend(writer);
            writer.Flush();

            system.ClearWorld();
            stream.Position = 0;
            using var reader = new BinaryReader(stream);
            Main.netMode = NetmodeID.MultiplayerClient;
            system.NetReceive(reader);
            if (stream.Position != stream.Length)
                throw new Exception("The receiver did not read the complete world payload.");
            RequireProgress(system, 3);

            return new { savedProgress = saved.GetInt(ProgressKey), payloadBytes = stream.Length };
        }
        finally
        {
            system.ClearWorld();
            Main.netMode = previousNetMode;
        }
    }

    private static TagCompound RequireProgress(ModSystem system, int expected)
    {
        var tag = new TagCompound();
        system.SaveWorldData(tag);
        int progress = tag.GetInt(ProgressKey);
        if (progress != expected || tag.ContainsKey(ProgressKey) != (expected != 0))
            throw new Exception($"Expected progress {expected} with the default omitted. Got {progress}.");
        return tag;
    }
}

using System;
using System.Collections.Generic;
using System.IO;
using Terraria;
using Terraria.ModLoader;

public sealed class AutoPresetImport : ModSystem
{
    public override void PostSetupContent()
    {
        if (Main.dedServ)
            return;

        var assets = new HashSet<string>(Mod.GetFileNames(), StringComparer.Ordinal);
        foreach (var asset in assets)
        {
            if (asset.StartsWith("Presets/Worlds/", StringComparison.Ordinal) &&
                asset.EndsWith(".wld", StringComparison.Ordinal))
                Import(assets, asset, "Presets/Worlds/", Main.WorldPath, ".wld", ".twld");
            else if (asset.StartsWith("Presets/Players/", StringComparison.Ordinal) &&
                     asset.EndsWith(".plr", StringComparison.Ordinal))
                Import(assets, asset, "Presets/Players/", Main.PlayerPath, ".plr", ".tplr");
        }
    }

    private void Import(HashSet<string> assets, string asset, string prefix, string directory,
        string extension, string sidecarExtension)
    {
        var id = asset[prefix.Length..^extension.Length];
        if (id.Length == 0 || id.Contains('/') || id.Contains('\\') ||
            id.EndsWith('.') || id.EndsWith(' ') ||
            id.IndexOfAny(new[] { '<', '>', ':', '"', '|', '?', '*' }) >= 0 ||
            id.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0)
            return;

        var sidecarAsset = prefix + id + sidecarExtension;
        if (!assets.Contains(sidecarAsset))
        {
            Mod.Logger.Warn($"Could not import preset {id}: missing packaged asset {sidecarAsset}.");
            return;
        }

        var stem = Path.Combine(directory, $"{Mod.Name}_{id}");
        var destination = stem + extension;
        var sidecar = stem + sidecarExtension;
        var temporaryStem = stem + "." + Guid.NewGuid().ToString("N");
        var temporary = temporaryStem + extension + ".tmp";
        var temporarySidecar = temporaryStem + sidecarExtension + ".tmp";
        var installedSidecar = false;
        var imported = false;

        try
        {
            if (File.Exists(destination) || File.Exists(sidecar))
            {
                Mod.Logger.Info($"Skipped preset {id}: destination already exists.");
                return;
            }

            var mainBytes = Mod.GetFileBytes(asset) ?? throw new IOException($"Missing packaged asset {asset}.");
            var sidecarBytes = Mod.GetFileBytes(sidecarAsset) ?? throw new IOException($"Missing packaged asset {sidecarAsset}.");
            Directory.CreateDirectory(directory);
            File.WriteAllBytes(temporary, mainBytes);
            File.WriteAllBytes(temporarySidecar, sidecarBytes);
            File.Move(temporarySidecar, sidecar);
            installedSidecar = true;
            File.Move(temporary, destination);
            imported = true;
            Mod.Logger.Info($"Imported preset {id}.");
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            Mod.Logger.Warn($"Could not import preset {id}: {ex.Message}");
        }
        finally
        {
            if (installedSidecar && !imported)
                DeleteAfterImport(sidecar);
            DeleteAfterImport(temporary);
            DeleteAfterImport(temporarySidecar);
        }
    }

    private void DeleteAfterImport(string path)
    {
        try
        {
            if (File.Exists(path))
                File.Delete(path);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            Mod.Logger.Warn($"Could not remove {path}: {ex.Message}");
        }
    }
}

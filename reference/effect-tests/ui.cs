#nullable enable
using System;
using Terraria;
using Terraria.Localization;
using Terraria.ModLoader;

namespace LabEffect;

public sealed class UiTest : IEffectTest
{
    public object Run(Mod? target)
    {
        if (target == null || !Main.dedServ)
            throw new Exception("Run on a dedicated server with the mod that defines the mana readout.");

        bool systemLoaded = target.TryFind<ModSystem>("ManaReadoutSystem", out _);
        bool inputLoaded = target.TryFind<ModPlayer>("ManaReadoutInput", out _);
        if (systemLoaded || inputLoaded)
            throw new Exception("A client-only mana readout type registered on the dedicated server.");

        LanguageManager.Instance.SetLanguage("en-US");
        string label = Language.GetTextValue(target.GetLocalizationKey("Keybinds.ToggleReadout.DisplayName"));
        string formatKey = target.GetLocalizationKey("UI.ManaReadout");
        string current = Language.GetTextValue(formatKey, 25, 100);
        string empty = Language.GetTextValue(formatKey, 0, 200);
        if (label != "Toggle Mana Readout" || current != "Mana: 25/100" || empty != "Mana: 0/200")
            throw new Exception($"Unexpected localized strings: '{label}', '{current}', '{empty}'.");

        return new { systemLoaded, inputLoaded, label, current, empty };
    }
}

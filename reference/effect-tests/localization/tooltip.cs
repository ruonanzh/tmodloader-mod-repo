using System;
using Terraria;
using Terraria.Localization;
using Terraria.ModLoader;
using Terraria.UI;

namespace LabEffect;

public sealed class TooltipTest : IEffectTest
{
    public object Run(Mod target)
    {
        var item = target.Find<ModItem>("StarElixir");
        var buff = target.Find<ModBuff>("StarPower");
        object Read(string language, string title, string effect, string buffTitle, string buffEffect)
        {
            LanguageManager.Instance.SetLanguage(language);
            ItemTooltip.InvalidateTooltips();
            var name = item.DisplayName.Value;
            var tip = item.Tooltip.Value.Replace("\r\n", "\n");
            var buffName = buff.DisplayName.Value;
            var buffTip = buff.Description.Value;
            if (name != title || tip != effect || buffName != buffTitle || buffTip != buffEffect)
                throw new Exception($"{language}: {name}, {tip}, {buffName}, {buffTip}");
            return new { language, name, tip, buffName, buffTip };
        }
        object English() => Read("en-US", "Fallen Star Elixir",
            "Increases magic damage by 30%\nLasts 5 minutes", "Starlight", "Magic damage increased by 30%");
        return new[] {
            English(),
            Read("zh-Hans", "\u661f\u8f89\u836f\u5242", "\u9b54\u6cd5\u4f24\u5bb3\u63d0\u9ad8 30%\n\u6301\u7eed 5 \u5206\u949f", "\u661f\u8f89", "\u9b54\u6cd5\u4f24\u5bb3\u63d0\u9ad8 30%"),
            English()
        };
    }
}

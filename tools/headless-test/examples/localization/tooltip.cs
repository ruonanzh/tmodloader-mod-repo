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
            Read("zh-Hans", "星辉药剂", "魔法伤害提高 30%\n持续 5 分钟", "星辉", "魔法伤害提高 30%"),
            English()
        };
    }
}

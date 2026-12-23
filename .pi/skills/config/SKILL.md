---
name: config
description: Add player preferences or shared gameplay settings with ModConfig.
---

# Mod settings

Use `ClientSide` for local display preferences. Use `ServerSide` for [shared rules](../multiplayer/SKILL.md). Read the current value where the effect runs. Use `ReloadRequired` only for changes that require a reload. Add [labels and descriptions](../localization/SKILL.md) for players.

## Inspection examples

Follow [game inspection](../game-inspector/SKILL.md) for open questions. Check configuration hooks and when the game reads settings.

Example for `inspect_game_api`.

```json
{"action":"members","target":"Terraria.ModLoader.Config.ModConfig"}
```

Example for `inspect_game_code`.

```json
{"action":"search","target":"ConfigManager.Load(","context":1,"limit":3}
```

## C# example

With Terraria.ModLoader.Config and System.ComponentModel, define a shared option. Read it with ModContent.GetInstance<TravelSettings>().ExtraSpeed.

```csharp
public sealed class TravelSettings : ModConfig
{
    public override ConfigScope Mode => ConfigScope.ServerSide;

    [DefaultValue(2)]
    [Range(0, 5)]
    public int ExtraSpeed = 2;
}
```

## Test the change

Adapt the [example test](../../../reference/effect-tests/config.cs) to the request. Check the scope and default. Change the setting twice and check the effect. Reopen the settings to check persistence.

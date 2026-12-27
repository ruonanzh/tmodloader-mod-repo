---
name: ui
description: Create or modify Terraria HUD overlays, panels, menus and keybinds with tModLoader. Covers interface layers, UI state, local input, localization and client verification.
---

# UI and keybinds

Use a `ModSystem` interface layer for HUD changes. For interactive controls, use `UIState` and `UserInterface`. For a shortcut, register a keybind and read it in `ModPlayer.ProcessTriggers()`. Follow [localization](../localization/SKILL.md) for UI text and key names.

For a question about existing UI, use `inspect_game_api` and `inspect_game_code` to identify the layer, draw method and input owner. For a confirmed change to a mod, follow [mod-creator](../mod-creator/SKILL.md).

For options in the Mod Configuration menu, see [settings](../config/SKILL.md).

## UI and mod artwork

Follow [2D art](../2d-art/SKILL.md). Reuse or recolor the matching vanilla asset.
Keep panel corners, borders, fill areas and transparent margins aligned with the draw code.

Example: compare an inventory slot, panel, boss health bar and resource icons.

```json
{"action":"preview","keys":["Images/Inventory_Back","Images/UI/PanelBackground","Images/UI/UI_BossBar","Images/Heart","Images/Mana"]}
```

Example: recolor a panel for a frost menu. The panel uses white pixels, so map white to the new color.

```json
{"action":"extract","key":"Images/UI/PanelBackground"}
```

```json
{"action":"recolor","type":"image","source":"<PanelBackground_png>","mode":"map","map":{"#FFFFFF":"#77CDEF"},"out":"your_mods/star/.preview/panel_v1.png"}
```

For [buff icons](../buff/SKILL.md#buff-icons-and-localization), town NPC heads and boss map icons, check the matching icon family.

```json
{"action":"preview","keys":["Images/Buff_2","Images/NPC_Head_1","Images/NPC_Head_Boss_0"]}
```

Example: adapt a buff icon to the frost palette.

```json
{"action":"extract","key":"Images/Buff_2"}
```

```json
{"action":"recolor","type":"image","source":"<Buff_2_png>","mode":"gradient","gradient":["#07182C","#127BC5","#9CEFFF","#FFFFFF"],"out":"your_mods/star/.preview/frost_buff_v1.png"}
```

For the mod list, place `icon.png` (80 × 80) and the optional `icon_small.png` (30 × 30)
at the mod source root. Check readability at both sizes.
For a presentation image, reuse the finished sprites and a relevant scene from the mod.
For a world scene, use the PNG from [world editing](../world-edit/SKILL.md).
Check menu controls at the player's UI scale.

## Add an overlay and shortcut

In a mod that loads on both sides, mark UI-only types with `[Autoload(Side = ModSide.Client)]`. A mod that consists entirely of client behavior can set `side = Client` in `build.txt`. Keep gameplay content in a mod that loads on both sides when a server and its clients need it.

For example, show a local player's current and maximum mana as text. Keep the readout closed until the player presses the remappable shortcut.

```csharp
#nullable enable
using System.Collections.Generic;
using Microsoft.Xna.Framework;
using Microsoft.Xna.Framework.Input;
using Terraria;
using Terraria.GameInput;
using Terraria.Localization;
using Terraria.ModLoader;
using Terraria.UI;

namespace MyMod;

[Autoload(Side = ModSide.Client)]
public sealed class ManaReadoutSystem : ModSystem
{
    internal static ModKeybind? ToggleReadout;
    private bool visible;

    public override void Load()
    {
        ToggleReadout = KeybindLoader.RegisterKeybind(Mod, "ToggleReadout", Keys.K);
    }

    public override void Unload()
    {
        ToggleReadout = null;
    }

    public override void OnWorldUnload() => visible = false;

    internal void Toggle() => visible = !visible;

    public override void ModifyInterfaceLayers(List<GameInterfaceLayer> layers)
    {
        int index = layers.FindIndex(layer => layer.Name == "Vanilla: Mouse Text");
        if (index < 0)
            return;

        layers.Insert(index, new LegacyGameInterfaceLayer(
            $"{Mod.Name}: Mana Readout", DrawReadout, InterfaceScaleType.UI));
    }

    private bool DrawReadout()
    {
        if (!visible || Main.gameMenu || Main.playerInventory)
            return true;

        Player player = Main.LocalPlayer;
        if (player.active && !player.dead)
        {
            string text = Language.GetTextValue(
                Mod.GetLocalizationKey("UI.ManaReadout"),
                player.statMana, player.statManaMax2);
            Utils.DrawBorderString(Main.spriteBatch, text, new Vector2(18f, 180f), Color.White);
        }
        return true;
    }
}

[Autoload(Side = ModSide.Client)]
public sealed class ManaReadoutInput : ModPlayer
{
    public override void ProcessTriggers(TriggersSet triggersSet)
    {
        if (ManaReadoutSystem.ToggleReadout?.JustPressed == true)
            ModContent.GetInstance<ManaReadoutSystem>().Toggle();
    }
}
```

Add these entries to `Localization/en-US.hjson`. Replace `MyMod` with the mod's actual internal name.

```hjson
Mods: {
    MyMod: {
        UI: {
            ManaReadout: "Mana: {0}/{1}"
        }
        Keybinds: {
            ToggleReadout: {
                DisplayName: Toggle Mana Readout
            }
        }
    }
}
```

Use `JustPressed` for one toggle per press. Use `Current` for an action that lasts while the key is held. When the shortcut affects everyone, send a request to the server and validate it there. Follow [multiplayer](../multiplayer/SKILL.md).

## Add interactive controls

Create the `UserInterface` and `UIState` on the client. Put the panel and buttons together in `UIState.OnInitialize()`. Attach click handlers to the relevant elements. Use vanilla UI elements and fonts or reference the existing vanilla texture path.

Open and close the panel with `UserInterface.SetState(state)` and `SetState(null)`. Call `UserInterface.Update(gameTime)` from `ModSystem.UpdateUI()` while the panel is open. Draw the interface with `UserInterface.Draw()` inside its layer. Supply the UI game time and `Main.spriteBatch`.

While the pointer is over an interactive panel, set `Main.LocalPlayer.mouseInterface = true` during the UI update so the gameplay input path can suppress click-through. Scope this to the interactive area. Clear the current UI state on world unload and release references on mod unload. Test closing through every supported path.

## Change an existing interface

Find the target layer by its verified name in `ModifyInterfaceLayers()`. To add an element near vanilla UI, insert a separate layer relative to the target. Use `InterfaceScaleType.UI` for HUD positions that should follow the UI scale.

If the request is to hide a whole verified layer, set that layer's `Active` flag to `false`. For one element inside a layer, trace how the layer draws it and look for a narrower hook. Keep the layer usable if the expected target is absent. Return `true` from an overlay's draw delegate so later layers can draw.

## Test UI and keybinds

Run `validate_mod` and follow [mod-creator](../mod-creator/SKILL.md). Adapt the [UI effect test](../../../reference/effect-tests/ui.cs) to the localization and server behavior in your mod. Copy it to the bound project's `.preview/tests/` and run the [headless effect runner](../../../tools/headless-test/README.md#test-gameplay-effects). The example targets a mod that loads on both sides and keeps the UI types client-only.

The headless test checks that the dedicated server loads the mod without registering either client type. It also checks the resolved label and formatted readout. A graphical client is required to test registration in Controls, rebinding, one toggle per press, positioning, mouse interaction and rendering. Enter a disposable world, open and close the UI twice, change UI scale and reopen the world. For interactive UI, check that the panel consumes clicks only where intended. Record the visible result and report it separately from the server checks.

For a percentage readout, check the localized text for 25 out of 100 mana. Check the layout in a client.

```csharp
if (current != "Mana: 25%") throw new Exception("Expected 25 percent.");
```

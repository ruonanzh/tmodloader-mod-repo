---
name: audio
description: Choose and play tModLoader sound effects and music.
---

# Sound and music

Start with `SoundID` or `MusicID`. For a custom sound, use a `SoundStyle` with the mod name and asset path without the extension.

Example: find how the game plays a sound and how tModLoader finds a music track.

`inspect_game_api`

```json
{"action":"search","target":"Terraria.Audio.SoundEngine.PlaySound","limit":3}
```

`inspect_game_code`

```json
{"action":"search","target":"GetMusicSlot(Mod mod","context":2,"limit":3}
```

Example: use the vanilla swing sound in `ModItem.SetDefaults`.

```csharp
Item.UseSound = SoundID.Item1;
```

For a separate effect, play it once on each relevant client. Check which side runs the hook.
Example: play a sound at the projectile when it breaks. Use `Terraria.Audio`.

```csharp
public override void OnKill(int timeLeft)
{
    if (!Main.dedServ)
        SoundEngine.PlaySound(SoundID.Shatter, Projectile.Center);
}
```

For a boss or biome, check `ModNPC.Music` or `ModSceneEffect.Music`.
Example: for a track at `Music/Frost.ogg`, set the boss music in `ModNPC.SetDefaults`.

```csharp
if (!Main.dedServ)
    Music = MusicLoader.GetMusicSlot(Mod, "Music/Frost");
```

For a music box, inspect `MusicLoader.AddMusicBox`.

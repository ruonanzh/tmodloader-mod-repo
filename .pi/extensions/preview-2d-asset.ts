import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { artReply, previewArtwork } from "../lib/art-commands.ts";

export default function register(pi: ExtensionAPI) {
  pi.registerTool({
    name: "preview_2d_asset",
    label: "Preview Terraria artwork",
    description:
      "Check the pixel grid without changing the source PNG. Use image to inspect a PNG or a complete sprite sheet. Use compareKey to display another texture alongside the input PNG at the same scale. The images can have different dimensions. It returns one inline preview with a target short side of 256 pixels. The longest side is at most 1600 pixels. The grid check uses the original PNG. Use out to save an exact copy of the original PNG in the bound project.\n\nUse on_ground to compare a PNG or one sprite sheet frame with the vanilla Guide NPC at the same pixel scale. It returns one inline image, the visible size and the bottom transparent margin. It creates no Art Card.\n\nCreate an Art Card for items, food, furniture, blocks, grass, walls, animations, equipment and mounts. Use find_game_asset to inspect original game textures.\n\nUse animation to play an existing vertical sprite sheet. The first image shows all frames. The second compares frame 0 with the vanilla Guide NPC at the same pixel scale when game textures are available. Use animated_item for animated inventory icons.\n\nFurniture, block, grass and wall previews also save a separate preview PNG.\n\nUse wearable to preview equipment, hairstyles and player body parts. Use mount to preview riding. Both return two images with their zoom levels and save a separate character PNG.\n\nThe first image shows the individual layers. The second compares the character before and after the changes.",
    promptSnippet:
      "Check and save original PNGs, compare sprites with the Guide, play sprite sheets, preview character appearance and mounts, and create Art Cards offline.",
    promptGuidelines: [
      "Use preview_2d_asset with image to inspect a PNG or sprite sheet. Use out to keep a copy of a player attachment. Use on_ground to check visible size, facing and bottom margins. Use the matching art type to create an Art Card.",
    ],
    parameters: Type.Object({
      type: Type.Union([
        Type.Literal("image"),
        Type.Literal("on_ground"),
        Type.Literal("item"),
        Type.Literal("animated_item"),
        Type.Literal("animation"),
        Type.Literal("food"),
        Type.Literal("furniture"),
        Type.Literal("block"),
        Type.Literal("grass"),
        Type.Literal("wall"),
        Type.Literal("wearable"),
        Type.Literal("mount"),
      ]),
      compareKey: Type.Optional(
        Type.String({
          description:
            "Optional. For image only. Resource key of the texture to compare with the input PNG.",
        }),
      ),
      source: Type.Union(
        [
          Type.String(),
          Type.Object({
            head: Type.Optional(Type.String()),
            body: Type.Optional(Type.String()),
            legs: Type.Optional(Type.String()),
            back: Type.Optional(Type.String()),
            wings: Type.Optional(Type.String()),
            handsOn: Type.Optional(Type.String()),
            handsOff: Type.Optional(Type.String()),
            front: Type.Optional(Type.String()),
            shoes: Type.Optional(Type.String()),
            waist: Type.Optional(Type.String()),
            shield: Type.Optional(Type.String()),
            neck: Type.Optional(Type.String()),
            face: Type.Optional(Type.String()),
            balloon: Type.Optional(Type.String()),
            beard: Type.Optional(Type.String()),
            hair: Type.Optional(Type.String()),
            hairAlt: Type.Optional(Type.String()),
            player: Type.Optional(
              Type.Object({}, { additionalProperties: Type.String() }),
            ),
          }),
          Type.Object({
            back: Type.Optional(Type.String()),
            backExtra: Type.Optional(Type.String()),
            front: Type.Optional(Type.String()),
            frontExtra: Type.Optional(Type.String()),
          }),
        ],
        {
          description:
            "A project PNG. For image and on_ground, you can also supply an absolute path to a local PNG or chat attachment. For wearable, supply PNG paths by equipment slot. Use hair and hairAlt for normal and under-hat hairstyles. Use player to replace base player textures by their original texture names. For mounts, supply PNG paths by layer. Image, on_ground, animation, wearable and mount previews also accept extracted game textures.",
        },
      ),
      appearance: Type.Optional(
        Type.Object(
          {
            hairStyle: Type.Optional(
              Type.Integer({
                minimum: 1,
                description: "Vanilla hairstyle number, starting at 1.",
              }),
            ),
            hairMode: Type.Optional(
              Type.Union(
                [
                  Type.Literal("full"),
                  Type.Literal("hat"),
                  Type.Literal("hide"),
                ],
                {
                  description:
                    "Hair visibility with headgear. Use full, hat or hide.",
                },
              ),
            ),
            skinVariant: Type.Optional(
              Type.Integer({
                minimum: 0,
                description: "Player body and clothing variant, starting at 0.",
              }),
            ),
            hairColor: Type.Optional(
              Type.String({ description: "Hair tint as a hex color." }),
            ),
            skinColor: Type.Optional(
              Type.String({ description: "Skin tint as a hex color." }),
            ),
            shirtColor: Type.Optional(
              Type.String({ description: "Shirt tint as a hex color." }),
            ),
          },
          {
            description:
              "Optional character appearance for wearable previews. Both comparison images use the same base appearance.",
          },
        ),
      ),
      out: Type.Optional(
        Type.String({
          description:
            "For image only. Workspace-relative path in the bound project. Save the original PNG without resizing or re-encoding it. Use the returned path.",
        }),
      ),
      tileSize: Type.Optional(
        Type.Array(Type.Integer({ minimum: 1 }), {
          minItems: 2,
          maxItems: 2,
          description:
            "Required for furniture. Width and height in world tiles.",
        }),
      ),
      states: Type.Optional(
        Type.Array(Type.String(), {
          description: "Furniture state descriptions in display order.",
        }),
      ),
      frames: Type.Optional(
        Type.Integer({
          minimum: 1,
          maximum: 64,
          description:
            "Total frame count in the sprite sheet. Required for animation and uncached animated items. For on_ground, the default is 1. For mounts, include the frame gaps in the sheet height.",
        }),
      ),
      frame: Type.Optional(
        Type.Integer({
          minimum: 0,
          description:
            "For on_ground, select a frame by its zero-based index. The default is 0.",
        }),
      ),
      heightBoost: Type.Optional(Type.Integer()),
      bodyFrame: Type.Optional(Type.Integer({ minimum: 0, maximum: 19 })),
      playerYOffsets: Type.Optional(
        Type.Union([Type.Integer(), Type.Array(Type.Integer())]),
      ),
      xOffset: Type.Optional(Type.Integer()),
      yOffset: Type.Optional(Type.Integer()),
      actions: Type.Optional(
        Type.Object(
          {},
          {
            additionalProperties: Type.Array(Type.Integer({ minimum: 0 }), {
              minItems: 1,
            }),
            description:
              "Animation or mount actions in display order. Use zero-based frame numbers. Repeat a number to hold a pose.",
          },
        ),
      ),
      duration: Type.Optional(
        Type.Number({
          exclusiveMinimum: 0,
          description:
            "Total duration of one complete animation loop in seconds. Animations default to 10 FPS. Required for uncached animated items.",
        }),
      ),
    }),
    async execute(_id, params, signal, _update, ctx) {
      // TypeBox infers object for the player texture dictionary.
      const source = params.source as Parameters<typeof previewArtwork>[0]["source"];
      return artReply(params.out, () => previewArtwork({ ...params, source }, ctx, signal));
    },
  });
}

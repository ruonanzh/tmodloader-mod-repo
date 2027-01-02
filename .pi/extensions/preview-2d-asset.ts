import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { artReply, previewArtwork } from "../lib/art-commands.ts";

export default function register(pi: ExtensionAPI) {
  pi.registerTool({
    name: "preview_2d_asset",
    label: "Preview Terraria artwork",
    description:
      "Use image to inspect a PNG, a complete sprite sheet or one frame. Long sheets with a known layout can wrap into rows. Use grid to locate pixels. Use compareKey for a comparison at the same scale. The two PNGs can have different dimensions. Image returns one inline preview with a target short side of 256 pixels and a maximum edge of 2000 pixels. The grid check uses the input pixels before scaling. Only image accepts out. It saves a copy of the original PNG in the bound project.\n\nUse onGround for a ground comparison in animation, furniture or mount previews. Use animation with frame to inspect one pose or a single PNG without creating an Art Card.\n\nCreate an Art Card for items, food, furniture, blocks, grass, walls, animations, equipment and mounts. Use find_game_asset to inspect original game textures.\n\nUse animation to play a vertical sprite sheet. The first image shows all frames. With onGround, the second image compares frame 0 with the Guide at the same pixel scale when game textures are available. Use animated_item for animated inventory icons. For both types, the APNG shows the first action with multiple frames. The Art Card keeps all actions.\n\nUse furniture to preview assembled furniture. Use direction to select a placement direction when available. Use block, grass or wall for connected terrain. These four types automatically save a preview PNG when they create an Art Card.\n\nUse wearable to preview equipment, hairstyles and player body parts. Use mount to preview riding. Both return two images with their zoom levels. Mount saves a character PNG. Wearable saves an Art Card, a character PNG and an APNG preview. With wearable and frame, return only the two inline images.\n\nThe first image shows the individual layers. The second compares the character before and after the changes.",
    promptSnippet:
      "Check and save original PNGs, compare sprites with the Guide, play sprite sheets, preview character appearance and mounts, and create Art Cards offline.",
    promptGuidelines: [
      "Use preview_2d_asset with image to inspect a PNG or sprite sheet. Use image with out to keep a copy of a player attachment. Use the matching art type for an Art Card. Set onGround to true to compare the sprite with the ground.",
    ],
    parameters: Type.Object({
      type: Type.Union([
        Type.Literal("image"),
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
      key: Type.Optional(
        Type.String({
          description:
            "For image only. Use the layout and pixel grid of this vanilla texture when the input follows its layout.",
        }),
      ),
      layoutKey: Type.Optional(
        Type.String({
          description:
            "Optional. For furniture, block, grass and wall. Use the vanilla texture layout that the sprite follows, including new mod content that copies a vanilla layout. Furniture defaults to style 0 unless itemId selects a style.",
        }),
      ),
      itemId: Type.Optional(
        Type.Integer({
          description:
            "Optional. For furniture only. Use the placing item's ItemID to select its vanilla tile and style. Do not supply a TileID. With layoutKey, use the item's style in the specified layout.",
        }),
      ),
      direction: Type.Optional(
        Type.Union([Type.Literal("PlaceLeft"), Type.Literal("PlaceRight")], {
          description:
            "Optional. For furniture with a vanilla layout only. Select PlaceLeft or PlaceRight from the available placements. Defaults to the first placement for the selected style.",
        }),
      ),
      onGround: Type.Optional(
        Type.Boolean({
          description:
            "Optional. Defaults to true for animation and false for furniture and mount. Show the Guide beside the selected frame or assembled furniture. For mount, show the same ground line before and after mounting.",
        }),
      ),
      compareKey: Type.Optional(
        Type.String({
          description:
            "Optional. For image only. Show this texture next to the input for visual comparison. This key does not set the input layout. With grid enabled, show only the input.",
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
            "A project PNG. For image or animation with frame, you can also supply an absolute path to a local PNG or chat attachment. For wearable, supply PNG paths by equipment slot. Use hair and hairAlt for normal and under-hat hairstyles. Use player to replace base player textures by their original texture names. For mounts, supply PNG paths by layer. Image, animation, wearable, mount, furniture, block, grass and wall previews also accept extracted game textures.",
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
            "Optional. For image only. Save an exact copy of the complete input PNG in the bound project, even when previewing one frame or a grid. Use the returned path.",
        }),
      ),
      tileSize: Type.Optional(
        Type.Array(Type.Integer({ minimum: 1 }), {
          minItems: 2,
          maxItems: 2,
          description:
            "Optional. For furniture only. Use the width and height of one state in world tiles for a custom grid with 16 × 16 pixel cells and 2-pixel gaps. This overrides itemId and layoutKey.",
        }),
      ),
      states: Type.Optional(
        Type.Array(Type.String(), {
          description: "Optional. For furniture with tileSize only. List the states in display order. Defaults to one state.",
        }),
      ),
      frames: Type.Optional(
        Type.Integer({
          minimum: 1,
          maximum: 64,
          description:
            "Optional. Total frame count. Required for a full animation and uncached animated items. With animation and frame, defaults to 1 for a single PNG. For image, the row count of a custom vertical sheet takes priority over key. For mounts, include the frame gaps in the sheet height.",
        }),
      ),
      frame: Type.Optional(
        Type.Integer({
          minimum: 0,
          description:
            "Optional. For image, animation and wearable only. Use a zero-based frame index for image or animation. With animation, return only the selected frame comparison or image. For wearable, select a player pose (0–19) and return only the two inline images. Without frame, show the full image or animation, or use pose 0 for wearable.",
        }),
      ),
      grid: Type.Optional(
        Type.Boolean({
          description:
            "For image only. Show the input or selected frame with zero-based grid coordinates. Defaults to false.",
        }),
      ),
      heightBoost: Type.Optional(
        Type.Integer({
          description:
            "Optional. For mount only. Additional player hitbox height in pixels. Defaults to 0.",
        }),
      ),
      bodyFrame: Type.Optional(
        Type.Integer({
          minimum: 0,
          maximum: 19,
          description:
            "Optional. For mount only. Zero-based rider body frame (0–19). Defaults to 3.",
        }),
      ),
      playerYOffsets: Type.Optional(
        Type.Union([Type.Integer(), Type.Array(Type.Integer())], {
          description:
            "Optional. For mount only. Rider offset in pixels. Positive values move the rider up. Supply one value or one per frame. Defaults to 0.",
        }),
      ),
      xOffset: Type.Optional(
        Type.Integer({
          description:
            "Optional. For mount only. Horizontal mount offset in pixels. Positive values move the mount right. Defaults to 1.",
        }),
      ),
      yOffset: Type.Optional(
        Type.Integer({
          description:
            "Optional. For mount only. Vertical mount offset in pixels. Positive values move the mount down. Defaults to 4.",
        }),
      ),
      actions: Type.Optional(
        Type.Object(
          {},
          {
            additionalProperties: Type.Array(Type.Integer({ minimum: 0 }), {
              minItems: 1,
            }),
            description:
              "Optional. For a full animation or mount. List actions in display order. Use zero-based frame numbers. Repeat a number to hold a pose. Defaults to sheet order.",
          },
        ),
      ),
      duration: Type.Optional(
        Type.Number({
          exclusiveMinimum: 0,
          description:
            "Optional. For a full animation or animated_item only. Seconds per loop. Animation defaults to 10 FPS. Required for uncached animated items.",
        }),
      ),
    }),
    async execute(_id, params, signal, _update, ctx) {
      // TypeBox infers object for the player texture dictionary.
      const source = params.source as Parameters<typeof previewArtwork>[0]["source"];
      return artReply(params, () => previewArtwork({ ...params, source }, ctx, signal));
    },
  });
}

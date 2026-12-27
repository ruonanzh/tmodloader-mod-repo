import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { artReply, previewArtwork } from "../lib/art-commands.ts";

export default function register(pi: ExtensionAPI) {
  pi.registerTool({
    name: "preview_2d_asset",
    label: "Preview Terraria artwork",
    description:
      "Preview existing Terraria artwork offline. Create Art Cards for items, food, furniture, terrain, walls and wearable equipment. Check the pixel grid and report inconsistencies without changing the source PNG.\n\nWearable previews return two images at 4× zoom. The first shows the equipment separately. The second compares the character before and after equipping it. The Wearable Art Card also shows movement and the original sprite sheets.",
    promptSnippet:
      "Preview existing artwork, try on equipment and create Art Cards offline.",
    promptGuidelines: [
      "Use preview_2d_asset to inspect existing artwork and create Art Cards. Review the returned images against the player's request.",
    ],
    parameters: Type.Object({
      type: Type.Union([
        Type.Literal("item"),
        Type.Literal("animated_item"),
        Type.Literal("food"),
        Type.Literal("furniture"),
        Type.Literal("block"),
        Type.Literal("grass"),
        Type.Literal("wall"),
        Type.Literal("wearable"),
      ]),
      source: Type.Union(
        [
          Type.String(),
          Type.Object({
            head: Type.Optional(Type.String()),
            body: Type.Optional(Type.String()),
            legs: Type.Optional(Type.String()),
            back: Type.Optional(Type.String()),
            wings: Type.Optional(Type.String()),
          }),
        ],
        {
          description:
            "A project PNG. For wearable equipment, supply one or more worn PNG paths by slot. Wearable previews also accept extracted game textures.",
        },
      ),
      tileSize: Type.Optional(
        Type.Array(Type.Integer({ minimum: 1 }), {
          minItems: 2,
          maxItems: 2,
          description: "Furniture width and height in world tiles.",
        }),
      ),
      states: Type.Optional(
        Type.Array(Type.String(), {
          description: "Furniture state descriptions in display order.",
        }),
      ),
      frames: Type.Optional(
        Type.Integer({
          minimum: 2,
          maximum: 64,
          description: "Number of frames in an animated item sheet.",
        }),
      ),
      duration: Type.Optional(
        Type.Number({
          exclusiveMinimum: 0,
          description:
            "Playback duration in seconds for one complete animation loop.",
        }),
      ),
    }),
    async execute(_id, params, signal, _update, ctx) {
      return artReply(undefined, () => previewArtwork(params, ctx, signal));
    },
  });
}

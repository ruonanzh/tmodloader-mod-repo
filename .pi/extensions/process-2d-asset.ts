import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { furnitureParameters } from "../lib/furniture-art.ts";
import { artReply, processArtwork } from "../lib/art-commands.ts";

const colorPattern = "^#[0-9A-Fa-f]{6}$";
const color = Type.String({ pattern: colorPattern });

export default function register(pi: ExtensionAPI) {
  pi.registerTool({
    name: "process_2d_asset",
    label: "Process Terraria artwork",
    description:
      "Recolor a PNG, animate a static item icon or create an Art Card from existing item, food, furniture or terrain block artwork offline. Animated item cards play the animation. Furniture cards let the player switch between states. Block cards show terrain connections.",
    promptSnippet:
      "Recolor PNGs, animate item icons or create Art Cards offline.",
    promptGuidelines: [
      "Use process_2d_asset for offline recoloring, item animation and Art Cards. Reuse the returned PNG for packaging.",
    ],
    parameters: Type.Object({
      ...furnitureParameters,
      action: Type.Union([
        Type.Literal("recolor"),
        Type.Literal("animate"),
        Type.Literal("preview"),
      ]),
      type: Type.Optional(
        Type.Union(
          [
            Type.Literal("image"),
            Type.Literal("item"),
            Type.Literal("animated_item"),
            Type.Literal("food"),
            Type.Literal("furniture"),
            Type.Literal("block"),
          ],
          {
            description:
              "Use image for general artwork, item for a static icon, animated_item for a vertical animation sheet, food for a three-row food sheet, furniture for a furniture tile sheet or block for a generated terrain tile sheet. Defaults to image.",
          },
        ),
      ),
      source: Type.String({
        description:
          "Project PNG or an extracted game PNG. For animated_item, food, furniture and block, use the complete sprite sheet.",
      }),
      out: Type.Optional(
        Type.String({
          description:
            "Workspace-relative PNG in the bound project. If the file exists, the tool appends a UUID. Use the returned path.",
        }),
      ),
      crop: Type.Optional(
        Type.Array(Type.Integer({ minimum: 0 }), {
          minItems: 4,
          maxItems: 4,
          description: "Source rectangle [x,y,width,height] in PNG pixels.",
        }),
      ),
      mask: Type.Optional(
        Type.String({
          description:
            "Same-size PNG. Nonzero alpha selects pixels for recoloring.",
        }),
      ),
      mode: Type.Optional(
        Type.Union(
          [Type.Literal("map"), Type.Literal("hue"), Type.Literal("gradient")],
          {
            description:
              "Use map for exact replacements, hue for a hue shift or gradient for shading.",
          },
        ),
      ),
      map: Type.Optional(
        Type.Object(
          {},
          {
            additionalProperties: color,
            description:
              "Exact #RRGGBB replacements. Other colors stay unchanged.",
          },
        ),
      ),
      targetColor: Type.Optional(
        Type.String({
          pattern: colorPattern,
          description: "Non-gray #RRGGBB hue target.",
        }),
      ),
      gradient: Type.Optional(
        Type.Array(color, {
          minItems: 2,
          description: "Two or more #RRGGBB colors from dark to light.",
        }),
      ),
      animation: Type.Optional(
        Type.Union([
          Type.Literal("glow"),
          Type.Literal("twinkle"),
          Type.Literal("pulse"),
          Type.Literal("shine"),
        ]),
      ),
      frames: Type.Optional(
        Type.Integer({
          minimum: 2,
          maximum: 64,
          description:
            "Number of animation frames from 2 to 64. For an existing animation sheet, use its actual frame count.",
        }),
      ),
      duration: Type.Optional(
        Type.Number({ exclusiveMinimum: 0, description: "Seconds per loop." }),
      ),
      strength: Type.Optional(
        Type.Number({
          exclusiveMinimum: 0,
          maximum: 1,
          description: "Effect strength above zero and up to one.",
        }),
      ),
    }),
    async execute(_id, params, signal, _update, ctx) {
      return artReply(params.out, () => processArtwork(params, ctx, signal));
    },
  });
}

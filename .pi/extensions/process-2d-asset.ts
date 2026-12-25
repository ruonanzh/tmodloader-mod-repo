import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { artReply, processArtwork } from "../lib/art-commands.ts";

const colorPattern = "^#[0-9A-Fa-f]{6}$";
const color = Type.String({ pattern: colorPattern });

export default function register(pi: ExtensionAPI) {
  pi.registerTool({
    name: "process_2d_asset",
    label: "Process Terraria artwork",
    description:
      "Recolor PNGs and sprite sheets offline, including items, food, terrain blocks, grass, walls and furniture. Animate static item icons or create Art Cards from existing artwork. Block, grass, walls and furniture recoloring preserves the original sheet layout and returns a PNG. Use preview to create an Art Card for a compatible generated sheet.",
    promptSnippet:
      "Recolor PNGs, animate item icons or create Art Cards offline.",
    promptGuidelines: [
      "Use process_2d_asset for offline recoloring, item animation and Art Cards. Reuse the returned PNG for packaging.",
    ],
    parameters: Type.Object({
      tileSize: Type.Optional(
        Type.Array(Type.Integer({ minimum: 1 }), {
          minItems: 2,
          maxItems: 2,
          description:
            "Required for furniture preview. Supply the width and height in world tiles. Recolor does not require tileSize.",
        }),
      ),
      states: Type.Optional(
        Type.Array(Type.String(), {
          description:
            "Optional. Furniture state descriptions in display order for preview.",
        }),
      ),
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
            Type.Literal("grass"),
            Type.Literal("wall"),
          ],
          {
            description:
              "Optional. Defaults to image. Use item for static item icons, animated_item for animated item sheets, food for food sheets, furniture for furniture sheets, block for terrain tile sheets, grass for grass sheets and wall for background wall sheets.",
          },
        ),
      ),
      source: Type.String({
        description:
          "Project PNG or an extracted game PNG. Recolor accepts original and generated sprite sheets of any size.",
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
              "Use map for exact color replacements. Use hue to change existing colors. Gray pixels stay gray. Use gradient to map brightness to colors, including grayscale images.",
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

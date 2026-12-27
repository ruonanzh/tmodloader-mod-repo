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
      "Recolor PNGs and sprite sheets offline. Use pixelate to restore a consistent 2 × 2 pixel grid without changing the PNG dimensions. Add a colored inner outline to a PNG when needed. Animate static item icons or turn an MP4 into a vertical sprite sheet and an Animation Art Card. Create Art Cards from existing artwork. Block, grass, walls and furniture recoloring preserves the original sheet layout and returns a PNG. Use preview to create an Art Card for compatible artwork. Wearable previews show equipment on a character and return a try-on image.",
    promptSnippet:
      "Recolor, pixelate or outline PNGs, animate item icons, convert videos to sprite sheets, preview equipment or create Art Cards offline.",
    promptGuidelines: [
      "Use process_2d_asset for offline recoloring, pixel grid repair (action=pixelate), optional outlines, item animation, video frame selection, equipment previews and Art Cards. Use the selected PNG for packaging.",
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
        Type.Literal("pixelate"),
        Type.Literal("outline"),
        Type.Literal("animate"),
        Type.Literal("preview"),
      ]),
      outline: Type.Optional(
        Type.Union([Type.Literal("adaptive"), Type.Literal("uniform")], {
          description:
            "For the outline action, adaptive darkens thick edges more than thin details. Uniform applies the same shading to all edges. Defaults to adaptive.",
        }),
      ),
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
            Type.Literal("wearable"),
            Type.Literal("video"),
          ],
          {
            description:
              "Optional. Defaults to image. Use video with animate to convert an MP4 to a sprite sheet. Use item for static item icons, animated_item for animated item sheets, food for food sheets, furniture for furniture sheets, block for terrain tile sheets, grass for grass sheets and wall for background wall sheets. Use wearable with preview to try on one or more equipment textures.",
          },
        ),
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
          }),
        ],
        {
          description:
            "For wearable previews, supply worn PNG paths by equipment slot. For video animation, use a project MP4. For other actions, use a project PNG or an extracted game PNG. Recolor accepts sprite sheets of any size.",
        },
      ),
      out: Type.Optional(
        Type.String({
          description:
            "Workspace-relative PNG in the bound project. If the file exists, the tool appends a UUID. Use the returned path.",
        }),
      ),
      size: Type.Optional(
        Type.Array(Type.Integer({ minimum: 1 }), {
          minItems: 2,
          maxItems: 2,
          description:
            "Width and height of one complete game frame in pixels. For character animations, use the Game frame dimensions returned by first_frame. Defaults to 64 × 64.",
        }),
      ),
      block: Type.Optional(
        Type.Integer({
          minimum: 1,
          description: "Pixel block size for video animation. Defaults to 2.",
        }),
      ),
      palette: Type.Optional(
        Type.Union([Type.String(), Type.Array(color)], {
          description:
            "Optional color list or project palette file. Apply these colors after pixelation and outlining.",
        }),
      ),
      chromaKey: Type.Optional(
        Type.String({
          pattern: colorPattern,
          description:
            "Background color to remove from video frames, in #RRGGBB. Defaults to the detected background color.",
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
        Type.Union(
          [
            Type.Integer({ minimum: 1 }),
            Type.Array(Type.Integer({ minimum: 0 }), { minItems: 1 }),
          ],
          {
            description:
              "For video, supply a frame count for uniform sampling or an array of zero-based source frame indices in playback order. Defaults to 8 frames. For item animations, supply the frame count from 2 to 64.",
          },
        ),
      ),
      duration: Type.Optional(
        Type.Number({
          exclusiveMinimum: 0,
          description:
            "Playback duration in seconds for the complete animation. Video animations default to 0.8 seconds.",
        }),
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

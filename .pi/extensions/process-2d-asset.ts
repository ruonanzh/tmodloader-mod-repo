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
      "Process PNGs and sprite sheets offline. Recolor artwork, repair the pixel grid or add a colored inner outline. Pixelate uses the most common color in each 2 × 2 pixel block. Outline darkens the edges inside the existing silhouette. Animate static item icons or convert an MP4 into a vertical sprite sheet. Multi-frame results from animate include an Art Card and an APNG preview. Recoloring an animated item also produces both. For video animation, trim transparent margins across all selected frames. The horizontal center and pixel scale stay the same.\n\nPixelate and outline keep the canvas size. Use key for a matching vanilla layout or frames for a custom vertical sheet. The tool processes each known frame separately and preserves the gaps. Recolor keeps the sheet layout.\n\nUse preview_2d_asset to preview existing artwork.",
    promptSnippet:
      "Recolor, pixelate or outline PNGs, animate item icons and convert videos to sprite sheets offline.",
    promptGuidelines: [
      "Use process_2d_asset for offline recoloring, pixel grid repair, optional outlines, item animation and video frame selection. Use the selected PNG for packaging.",
    ],
    parameters: Type.Object({
      action: Type.Union([
        Type.Literal("recolor"),
        Type.Literal("pixelate"),
        Type.Literal("outline"),
        Type.Literal("animate"),
      ]),
      key: Type.Optional(
        Type.String({
          description:
            "Optional. For pixelate and outline only. Use a matching vertical layout from docs/game-data/asset-frames.tsv (frameCount > 1). Leave key unset for block, grass and wall.",
        }),
      ),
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
            Type.Literal("video"),
          ],
          {
            description:
              "Optional. Defaults to image. Use item for static item icons, animated_item for animated item sheets, food for food sheets, furniture for furniture sheets, block for terrain tile sheets, grass for grass sheets and wall for background wall sheets. Use video with animate to convert an MP4 to a sprite sheet.",
          },
        ),
      ),
      source: Type.String({
        description:
          "A project PNG or an extracted game PNG. For video animation, use a project MP4.",
      }),
      out: Type.String({
        description:
          "Workspace-relative PNG in the bound project. If the file exists, the tool appends a UUID. Use the returned path.",
      }),
      size: Type.Optional(
        Type.Array(Type.Integer({ minimum: 1 }), {
          minItems: 2,
          maxItems: 2,
          description:
            "Optional. For video animation only. Canvas width and height in pixels. Use the Animation canvas dimensions from first_frame. Defaults to 64 × 64.",
        }),
      ),
      trim: Type.Optional(
        Type.Boolean({
          description:
            "Optional. For video animation only. Defaults to true. Remove shared transparent margins after processing. Set to false to keep the complete animation canvas.",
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
            "Optional. For video animation only. Color list or project palette file. Defaults to 48 colors.",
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
          description:
            "Optional. For recolor and item animation only. Excludes animated_item. Source rectangle [x, y, width, height] in pixels.",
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
              "Optional. Required for recolor with mode=map. Exact #RRGGBB replacements. Other colors stay unchanged.",
          },
        ),
      ),
      targetColor: Type.Optional(
        Type.String({
          pattern: colorPattern,
          description:
            "Optional. Required for recolor with mode=hue. Non-gray #RRGGBB target color.",
        }),
      ),
      gradient: Type.Optional(
        Type.Array(color, {
          minItems: 2,
          description:
            "Optional. Required for recolor with mode=gradient. Two or more #RRGGBB colors from dark to light.",
        }),
      ),
      animation: Type.Optional(
        Type.Union(
          [
            Type.Literal("glow"),
            Type.Literal("twinkle"),
            Type.Literal("pulse"),
            Type.Literal("shine"),
          ],
          {
            description:
              "Optional. Required for action=animate with type=item. Choose glow, twinkle, pulse or shine.",
          },
        ),
      ),
      frames: Type.Optional(
        Type.Union(
          [
            Type.Integer({ minimum: 1 }),
            Type.Array(Type.Integer({ minimum: 0 }), { minItems: 1 }),
          ],
          {
            description:
              "For pixelate and outline, use an integer for the number of equal rows in a custom vertical PNG. This count takes priority over key. With animated_item, each row includes a 2-pixel gap at the bottom.\nFor video, supply a frame count for uniform sampling or an array of zero-based source frame indices in playback order. Defaults to 8 frames. To animate an item, supply the frame count from 2 to 64.",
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
          description:
            "Item animation strength (pulse, glow, shine or twinkle).\nRange: (0, 1]. Default: 0.65.",
        }),
      ),
    }),
    async execute(_id, params, signal, _update, ctx) {
      return artReply(params, () => processArtwork(params, ctx, signal));
    },
  });
}

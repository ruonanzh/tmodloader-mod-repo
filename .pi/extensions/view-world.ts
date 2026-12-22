import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { worldPaths } from "../../tools/world/paths.ts";
import {
  modFile,
  portablePath,
  publishArtOutput,
} from "../lib/art-tool-files.ts";
import { markdownPath } from "../lib/asset-worker.ts";
import { worldEditorLink } from "../../tools/world/delivery.ts";
import type { viewWorld } from "../../tools/world/view.ts";
import { runWorldProcess } from "../lib/world-process.ts";

type RenderedView = Omit<Awaited<ReturnType<typeof viewWorld>>, "png"> & {
  png: string;
};

export default function register(pi: ExtensionAPI) {
  pi.registerTool({
    name: "view_world",
    label: "View world",
    description:
      "Render the working map of a Terraria world project as a PNG. Omit x and y for the whole world. Supply both tile coordinates for a crop centered at x and y. With center coordinates, set width and height in tiles. The defaults are 600 and 360. The tool adjusts zoom and keeps the crop within world bounds.",
    promptSnippet: "View a Terraria world map or a tile region",
    promptGuidelines: [
      "Use view_world to inspect a world visually. Supply both x and y to inspect a region at specific tile coordinates.",
    ],
    parameters: Type.Object({
      world: Type.String({
        description:
          "Path to the selected project.world.json. Relative paths start at the workspace root.",
      }),
      out: Type.Optional(
        Type.String({
          description:
            "Optional workspace-relative PNG output path. Save the rendered image for reuse in previews, Mod Pages or chat.",
        }),
      ),
      x: Type.Optional(
        Type.Integer({ minimum: 0, description: "Center tile X coordinate." }),
      ),
      y: Type.Optional(
        Type.Integer({ minimum: 0, description: "Center tile Y coordinate." }),
      ),
      width: Type.Optional(
        Type.Integer({
          minimum: 1,
          description: "Crop width in tiles. Default 600.",
        }),
      ),
      height: Type.Optional(
        Type.Integer({
          minimum: 1,
          description: "Crop height in tiles. Default 360.",
        }),
      ),
    }),
    async execute(_id, args, signal, _update, ctx) {
      const {
        file: manifest,
        root,
        workspace,
      } = worldPaths(args.world, ctx.cwd);
      const target =
        args.out === undefined
          ? undefined
          : modFile(workspace, root, args.out, ".png");
      const { png, ...bounds }: RenderedView = JSON.parse(
        await runWorldProcess(ctx.cwd, { action: "view", args }, signal),
      );
      const { x, y, width, height } = bounds;
      const lines = [
        `PASS World map with top-left tile (${x}, ${y}), ${width} x ${height} tiles.`,
        worldEditorLink(workspace, manifest),
      ];
      const output =
        target &&
        publishArtOutput(workspace, target, Buffer.from(png, "base64"));
      if (target && output) {
        lines.push(`[World PNG](${markdownPath(output)})`);
        if (output !== portablePath(workspace, target)) {
          lines.push(`NOTE: OUTPUT_CONFLICT. Renamed to ${output}.`);
        }
      }
      return {
        content: [
          {
            type: "text",
            text: lines.join("\n\n"),
          },
          {
            type: "image",
            data: png,
            mimeType: "image/png",
          },
        ],
        details: output ? { ...bounds, output } : bounds,
      };
    },
  });
}

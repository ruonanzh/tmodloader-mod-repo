import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { viewWorld } from "../../tools/world/view.ts";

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
          "World project manifest at your_mods/<project>/world/project.world.json. Relative paths start at the workspace root.",
      }),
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
    async execute(_id, args, _signal, _update, ctx) {
      const { png, ...bounds } = await viewWorld(ctx.cwd, args);
      const { x, y, width, height } = bounds;
      return {
        content: [
          {
            type: "text",
            text: `PASS World map with top-left tile (${x}, ${y}), ${width} x ${height} tiles.`,
          },
          {
            type: "image",
            data: png.toString("base64"),
            mimeType: "image/png",
          },
        ],
        details: bounds,
      };
    },
  });
}

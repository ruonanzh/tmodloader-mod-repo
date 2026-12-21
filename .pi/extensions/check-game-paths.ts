import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { paths } from "../lib/game-paths.ts";
export default function register(pi: ExtensionAPI) {
  pi.registerTool({
    name: "check_game_paths",
    label: "check game paths",
    description:
      "Verify Terraria and tModLoader paths without scanning Steam or writing state. Both targets require tModLoader. Only tml checks the Terraria Content directory.",
    promptSnippet: "Check game and mod paths without scanning or writing",
    promptGuidelines: [
      "Use check_game_paths to check a path from the player or a recorded path. The tool does not scan Steam libraries or change workspace state.",
      "check_game_paths does not write .gamer-agent.local.json. Use set_game_dir to record a directory from the player. Use try_set_game_dir for automatic discovery.",
    ],
    parameters: Type.Object({
      target: Type.Optional(
        Type.Union([Type.Literal("tml"), Type.Literal("code")], {
          description:
            "Optional. Defaults to tml. Both targets require tModLoader. Only tml checks the Terraria Content directory.",
        }),
      ),
      gameDir: Type.Optional(Type.String()),
      tmlDir: Type.Optional(Type.String()),
    }),
    async execute(_id, p, signal, _update, ctx) {
      const result = paths(ctx.cwd, "check", p, {
        target: p.target === "code" ? "code" : "tml",
      });
      return {
        content: [{ type: "text" as const, text: result.text }],
        details: result,
      };
    },
  });
}

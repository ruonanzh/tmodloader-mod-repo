import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { runtime } from "../lib/runtime.ts";
export default function register(pi: ExtensionAPI) {
  pi.registerTool({
    name: "check_runtime",
    label: "check runtime",
    description:
      "Check and record prerequisites for tModLoader builds or code inspection. A successful build still requires validate_mod.",
    promptSnippet: "Check prerequisites after recording the game directory",
    promptGuidelines: [
      "Use check_runtime with target tml for builds (default) or code for inspection. Check again after setup.",
    ],
    parameters: Type.Object({
      target: Type.Optional(
        Type.Union([
          Type.Literal("tml"),
          Type.Literal("code"),
        ]),
      ),
    }),
    async execute(_id, p, signal, _update, ctx) {
      const result = await runtime(ctx.cwd, p.target ?? "tml", false);
      return {
        content: [{ type: "text" as const, text: result.text }],
        details: result,
      };
    },
  });
}

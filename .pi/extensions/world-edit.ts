import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { runWorldProcess } from "../lib/world-process.ts";

export default function register(pi: ExtensionAPI) {
  pi.registerCommand("apply-world-edit", {
    handler: async (args, ctx) => {
      await runWorldProcess(ctx.cwd, { action: "apply", args });
    },
  });
}

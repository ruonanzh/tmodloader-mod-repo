import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { project, toolFailure } from "../lib/mod-artifacts.ts";
import {
  install,
  InstallFailure,
  NameConflict,
} from "../lib/mod-installation.ts";
// Adapted from AOTA 4d2fb22.
function failure(reason: string, detail: string, next: string) {
  const text = `FAIL: ${detail}\nNEXT: ${next}`;
  return {
    content: [{ type: "text" as const, text }],
    details: { ok: false, reason, detail, text },
  };
}

export default function register(pi: ExtensionAPI) {
  pi.registerTool({
    name: "install_mod",
    label: "install mod",
    description:
      "Use action=install to install and verify the validated .tmod. The result reports the display name, internal name, installed path and enabled status. Bundled players and worlds are imported when the enabled mod loads. For a new mod with a name conflict, the tool suggests an available internal name. Use action=uninstall to remove the installed copy only if it matches the installation receipt. This tool does not change which mods are enabled.",
    promptSnippet:
      "Install a validated project or remove its recorded game copy",
    promptGuidelines: [
      "Use install_mod with action=install only when the player explicitly requests installation or an update to the game copy. First ensure validate_mod passed for this version.",
      "Design approval alone does not authorize install_mod. Keep the validated project in the workspace unless the player requested installation.",
      "When install_mod suggests an available internal name for a new mod, follow mod-installer to rename, rebuild, test and retry automatically. Preserve existing mods and their identities.",
      "After install_mod reports a verified installation, use the display name when you tell the player how to find the mod in Manage Mods. Follow the reported next step. Installation and enablement do not confirm successful loading.",
      "Use install_mod with action=uninstall when the player requests removal.",
    ],
    parameters: Type.Object({
      modDir: Type.String({
        description:
          "Player mod directory under your_mods/. Relative paths start at the workspace root.",
      }),
      action: Type.Optional(
        Type.Union([Type.Literal("install"), Type.Literal("uninstall")]),
      ),
    }),
    async execute(_id, p, signal, _update, ctx) {
      const mod = project(ctx.cwd, p.modDir);
      const action = p.action ?? "install";
      if (action !== "install" && action !== "uninstall")
        throw new Error("INVALID_ACTION: Choose install or uninstall.");
      try {
        const result = await install(mod, action);
        return {
          content: [{ type: "text" as const, text: result.text }],
          details: result,
        };
      } catch (e) {
        toolFailure(e);
        if (e instanceof NameConflict) {
          const text = `FAIL: ${e.message}\nSuggested internal name: ${e.suggestedName}.\nThe existing mod was left unchanged.\nNEXT: For a new mod, follow mod-installer to rename the internal identity. Run validate_mod, repeat the relevant tests and retry install_mod. For an existing mod or uncertain ownership, stop and report the conflict.`;
          return {
            content: [{ type: "text" as const, text }],
            details: {
              ok: false,
              reason: "NAME_CONFLICT",
              name: e.internalName,
              suggestedName: e.suggestedName,
              detail: e.message,
              text,
            },
          };
        }
        if (e instanceof InstallFailure && e.reason === "STALE_PRESETS")
          return failure(e.reason, e.message, "Run validate_mod again.");
        if (e instanceof InstallFailure)
          return failure(
            e.reason,
            e.message,
            e.reason === "NO_TARGET"
              ? "Run try_set_game_dir or set_game_dir."
              : "Run validate_mod and fix the reported problems.",
          );
        return failure(
          "INSTALL_CONFLICT",
          String(e),
          "Check the installation receipt and the installed copy before retrying.",
        );
      }
    },
  });
}

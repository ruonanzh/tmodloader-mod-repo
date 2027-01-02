import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { boundProject } from "../lib/mod-project.ts";
import { toolFailure } from "../lib/mod-artifacts.ts";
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
      "Install or update a validated .tmod. Reinstallation updates the recorded file. If only the filename is taken, the tool selects an available filename. If the internal name is taken, the tool suggests a new internal name for a new mod. The result reports the display name, internal name, installed path and enabled status. Bundled players and worlds are imported when the enabled mod loads. This tool does not change which mods are enabled.",
    promptSnippet: "Install or update a validated tModLoader mod",
    promptGuidelines: [
      "Use install_mod only when the player explicitly requests installation or an update. First ensure validate_mod passed for this version.",
      "Design approval alone does not authorize install_mod.",
      "When install_mod suggests a new internal name, follow mod-installer.",
      "After install_mod succeeds, use the display name when telling the player how to find the mod in Manage Mods.",
    ],
    parameters: Type.Object({
      modDir: Type.String({
        description:
          "The project bound to this session under your_mods/. Relative paths start at the workspace root.",
      }),
    }),
    async execute(_id, p, signal, _update, ctx) {
      const mod = boundProject(ctx, p.modDir);
      if ("action" in p && p.action !== "install")
        throw new Error(
          "INVALID_ACTION: install_mod only installs or updates.",
        );
      try {
        const result = await install(mod);
        return {
          content: [{ type: "text" as const, text: result.text }],
          details: result,
        };
      } catch (e) {
        toolFailure(e);
        if (e instanceof NameConflict) {
          const text = `FAIL: ${e.message}\nSuggested internal name: ${e.suggestedName}\nNEXT: Follow mod-installer to rename and rebuild the new mod.`;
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

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { boundProject } from "../lib/mod-project.ts";
import { validate } from "../lib/mod-artifacts.ts";
import { newModNameConflict } from "../lib/mod-installation.ts";
export default function register(pi: ExtensionAPI) {
  pi.registerTool({
    name: "validate_mod",
    label: "validate mod",
    description:
      "Validate and build a tModLoader project in isolation. Package mod code, player presets and selected worlds into one .tmod. Projects containing only presets are supported. Warn about internal name conflicts for new mods.",
    promptSnippet: "Validate and package a tModLoader mod, players and worlds",
    promptGuidelines: [
      "Run validate_mod after completing the requested changes and before install_mod.",
      "When validate_mod suggests a new internal name, follow mod-installer before creating presets.",
    ],
    parameters: Type.Object({
      modDir: Type.String({
        description:
          "The project bound to this session under your_mods/. Relative paths start at the workspace root.",
      }),
    }),
    async execute(_id, p, signal, _update, ctx) {
      const mod = boundProject(ctx, p.modDir);
      const result = await validate(mod, signal);
      const conflict = result.ok && newModNameConflict(mod);
      if (conflict) {
        const warning = `${conflict.message}\nSuggested internal name: ${conflict.suggestedName}`;
        result.warnings.push(warning);
        result.text += "\nWARN: " + warning;
      }
      return {
        content: [{ type: "text" as const, text: result.text }],
        details: result,
      };
    },
  });
}

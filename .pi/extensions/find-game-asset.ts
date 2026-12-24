import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { readFileSync } from "node:fs";
import { relative, sep } from "node:path";
import { previewMarkdown, runAssetWorker } from "../lib/asset-worker.ts";
import { truncate } from "../lib/tool-output.ts";

export default function register(pi: ExtensionAPI) {
  pi.registerTool({
    name: "find_game_asset",
    label: "Find game asset",
    description:
      "Find, compare and extract Terraria images from vanilla files and Workshop resource packs. Search by name, game ID, key or type. Search returns up to 10 matches ranked by relevance. Higher scores (0 to 100) indicate closer matches. Preview returns a numbered comparison sheet. Info returns dimensions and source details. Extract saves an original-size PNG. Batch returns a manifest of extracted images. Use `item.png` for editing or generation. `item.path` is the original game or Workshop file.",
    promptSnippet:
      "Compare and extract original Terraria and Workshop textures",
    promptGuidelines: [
      "Use find_game_asset directly with known resource keys. Search when the resource key is unknown.",
    ],
    parameters: Type.Object({
      action: Type.Union([
        Type.Literal("search"),
        Type.Literal("preview"),
        Type.Literal("info"),
        Type.Literal("extract"),
        Type.Literal("batch"),
      ]),
      query: Type.Optional(
        Type.String({
          description: "Optional. Search by name, game ID or resource key.",
        }),
      ),
      source: Type.Optional(
        Type.String({
          description:
            "Optional. Defaults to vanilla. Supply a Workshop item ID as text to use that resource pack.",
        }),
      ),
      key: Type.Optional(
        Type.String({
          description:
            "Required for info and extract. Resource key without the file extension.",
        }),
      ),
      keys: Type.Optional(
        Type.Array(Type.String(), {
          minItems: 1,
          maxItems: 200,
          description:
            "Required for preview. Supply up to 12 resource keys. For batch, supply up to 200 keys or use type.",
        }),
      ),
      type: Type.Optional(
        Type.String({
          description:
            "Optional. File prefix such as Item, NPC or Tiles. Use for search or batch.",
        }),
      ),
    }),
    async execute(_id, p, signal, _update, ctx) {
      if (p.action === "batch" && !p.keys?.length && !p.type?.trim())
        throw Error("INVALID_SELECTION: Batch requires keys or type.");
      if (p.action === "preview" && (!p.keys?.length || p.keys.length > 12))
        throw Error("INVALID_SELECTION: Preview requires 1 to 12 keys.");
      if (p.action === "info" && !p.key)
        throw Error("INVALID_SELECTION: Info requires key.");
      if (p.action === "extract" && !p.key)
        throw Error("INVALID_SELECTION: Extract requires key.");
      const details = await runAssetWorker<{
        status: string;
        next?: string;
        preview?: string;
      }>({ cwd: ctx.cwd, params: p }, signal);
      const body = JSON.stringify(details);
      const text =
        details.status +
        " " +
        truncate(body) +
        (details.preview
          ? "\nUse Markdown in the chat reply. Include both the preview and the separate file link. Use the player's language in the labels. Keep the link targets.\n" +
            previewMarkdown(
              relative(ctx.cwd, details.preview).split(sep).join("/"),
            )
          : "") +
        (details.next ? "\nNEXT: " + details.next : "");
      const content = [
        { type: "text" as const, text },
        ...(details.preview
          ? [
              {
                type: "image" as const,
                data: readFileSync(details.preview).toString("base64"),
                mimeType: "image/png",
              },
            ]
          : []),
      ];
      return { content, details };
    },
  });
}

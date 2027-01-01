import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type, type TSchema } from "typebox";
import { inspectorOutputSchema } from "../../vendor/csharp-game-inspector/lib/structured.ts";
import { createCodeInspector } from "../../vendor/csharp-game-inspector/extensions/inspect-game-code.ts";
import { loadConfig } from "../../vendor/csharp-game-inspector/lib/decompile.ts";
import { invalidProbeFile } from "../../vendor/csharp-game-inspector/lib/probe.ts";
import { expandHome } from "../lib/game-paths.ts";
import { serialize } from "../lib/decompile.ts";
import { requireManagedDir } from "../lib/api-sources.ts";
import { ensureProbe, runtimePath, runManaged } from "../lib/probe.ts";

const inspect = createCodeInspector({
  invalidProbeFile,
  ensureProbe,
  requireManagedDir,
  expandHome,
  runAsync: runManaged,
  serialize,
  loadConfig,
  gameName: () => "tModLoader",
  sdk() {
    const found = Boolean(runtimePath());
    return { found, ready: found, version: found ? "10" : null, required: 10 };
  },
});

export default function register(pi: ExtensionAPI) {
  pi.registerTool({
    name: "inspect_game_code",
    label: "Inspect tModLoader code",
    description:
      "Search the local C# dump of tModLoader.dll. Check cache coverage, read a type or member, or rebuild the dump. Queries rebuild a missing or stale dump automatically.",
    promptSnippet:
      "Find tModLoader source lines, types and member implementations",
    promptGuidelines: [
      "Before using inspect_game_code to investigate game mechanics, trace execution or compare implementations, read the game-inspector skill. Use codemode when available to filter and summarize results.",
      "Use inspect_game_code for cross-file source searches or when a current dump is available. A missing or stale dump triggers a full rebuild. Prefer inspect_game_api decompile for a known type or method.",
      "Use inspect_game_code status to check coverage. On PARTIAL, report missing assemblies or failed types. Use inspect_game_api for affected types. Keep decompiled code local.",
      "In CodeMode, inspect_game_code returns an object. Read rows for search or text for source. Use page in CodeMode and # Page: JSON in direct calls. Follow next_offset. Stop when next_offset is null.",
    ],
    outputSchema: inspectorOutputSchema as TSchema,
    parameters: Type.Object(
      {
        action: Type.Union(
          [
            Type.Literal("status"),
            Type.Literal("search"),
            Type.Literal("type"),
            Type.Literal("body"),
            Type.Literal("dump"),
          ],
          {
            description:
              "status: is the dump current, and what does it cover. search: find a name in file paths and lines. type: one type's file. body: one member of a type. dump: rebuild the tModLoader.dll source cache.",
          },
        ),
        target: Type.Optional(
          Type.String({
            description:
              "For search, a name substring. For type and body, an exact type name, a unique short name, or a nested type name such as Outer.Inner.",
          }),
        ),
        context: Type.Optional(
          Type.Integer({
            minimum: 0,
            maximum: 50,
            description:
              "Optional. For search, include this many lines before and after each matching line. Defaults to 0.",
          }),
        ),
        member: Type.Optional(
          Type.String({
            description:
              "Optional. Required for action=body. Plain member names match whole words. Matching ignores case.",
          }),
        ),
        limit: Type.Optional(
          Type.Integer({
            minimum: 1,
            description:
              "Optional. Maximum matches for search or body lines for type and body. Defaults to 50 matches or 200 lines. Headers do not count. Output limits may shorten a page.",
          }),
        ),
        offset: Type.Optional(
          Type.Integer({
            minimum: 0,
            description:
              "Optional. Skip matches for search or body lines for type and body. Defaults to 0.",
          }),
        ),
        force: Type.Optional(
          Type.Boolean({
            description:
              "Rebuild even when the dump looks current (action=dump).",
          }),
        ),
      },
      { additionalProperties: false },
    ),
    execute: async (_id, params, _signal, onUpdate, ctx) => {
      if ("assemblies" in params)
        throw Error(
          "INVALID_ARGS: The source cache covers only tModLoader.dll.",
        );
      return inspect(params, ctx, onUpdate);
    },
  });
}

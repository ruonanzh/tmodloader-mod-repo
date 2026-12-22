import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type, type TSchema } from "typebox";
import { inspectorOutputSchema } from "../../vendor/csharp-game-inspector/lib/structured.ts";
import { createApiInspector } from "../../vendor/csharp-game-inspector/extensions/inspect-game-api.ts";
import {
  probeDll,
  invalidProbeFile,
} from "../../vendor/csharp-game-inspector/lib/probe.ts";
import { createSelector, groupLabels } from "../lib/api-sources.ts";
import { runtimePath, runManaged } from "../lib/probe.ts";

const inspector = () =>
  createApiInspector({
    runAsync: runManaged,
    probeDll,
    invalidProbeFile,
    selectSources: createSelector(),
    groupLabels,
    missingTargetHint: "NEXT: Run try_set_game_dir to locate tModLoader.dll.",
    dotnetPath: runtimePath,
  });

export default function register(pi: ExtensionAPI) {
  pi.registerTool({
    name: "inspect_game_api",
    label: "Inspect tModLoader API",
    description:
      "Inspect tModLoader.dll and selected tModLoader libraries without executing game code. Browse types and members. Find signatures, property accessors, callers, direct callees, field and property accesses, derived types, interface implementations and overrides. Read C#, IL and string literals.",
    promptSnippet:
      "Inspect types, signatures, static relationships, IL and C# in tModLoader.dll",
    promptGuidelines: [
      "Before using inspect_game_api for impact analysis, reference counting, multiple queries or paginated investigation, read the game-inspector skill. Use codemode when available to process results and aggregate statistics in one traversal.",
      "Use inspect_game_api search before using an unfamiliar API. Verify the signature and declaring type with members. For example, search for ModItem.ModifyTooltips.",
      "For inspect_game_api search and members, check get, set, init and accessor visibility before assigning a property. Accessors alone do not establish the property's overall visibility.",
      "inspect_game_api defaults to tModLoader.dll. Use dll=engine for FNA and ReLogic, hooks for TerrariaHooks or all for all four assemblies. Use targetDll to name a definition outside the scan.",
      "Use inspect_game_api references to find callers and callees to check direct calls. Static references can miss reflection and dynamic dispatch. Use decompile to verify a known type or method without rebuilding the source dump.",
      "In CodeMode, inspect_game_api returns an object. Use rows and page or pages. For direct calls, read # Page: JSON. Follow the exact next_offset. For multi-assembly search or strings, if an assembly returns no rows and its offset stays unchanged, continue with its exact dll and reported next_offset. Stop at null. Report missing coverage on PARTIAL.",
    ],
    outputSchema: inspectorOutputSchema as TSchema,
    parameters: Type.Object(
      {
        action: Type.Union(
          [
            Type.Literal("search"),
            Type.Literal("members"),
            Type.Literal("decompile"),
            Type.Literal("il"),
            Type.Literal("strings"),
            Type.Literal("references"),
            Type.Literal("callees"),
            Type.Literal("derived"),
          ],
          {
            description:
              "search: find types and member signatures. members: list members and base types. references: find static callers and member accesses. decompile: read C#. il: read IL. strings: find string literals. callees: list direct method and constructor call targets. derived: find derived types, interface implementations and member overrides.",
          },
        ),
        target: Type.Optional(
          Type.String({
            description:
              "Optional for search and strings. Omit to browse the selected assemblies. For search, use a substring or qualified member name. For strings, use a literal substring. Required for other actions. Use the exact full type name. For global namespace types, use the type name alone.",
          }),
        ),
        member: Type.Optional(
          Type.String({
            description:
              "Required for references and callees. Optional for derived, decompile and il. Supply the member name without its declaring type or parameter list. For derived, restrict results to overrides or interface member implementations.",
          }),
        ),
        dll: Type.Optional(
          Type.String({
            description:
              "Optional. Defaults to game (tModLoader). Use engine (FNA and ReLogic), hooks (TerrariaHooks), all or an exact assembly name with or without .dll.",
          }),
        ),
        targetDll: Type.Optional(
          Type.String({
            description:
              "Optional. For references and derived, name the declaring assembly. Defaults to the scan selection.",
          }),
        ),
        access: Type.Optional(
          Type.Union(
            [
              Type.Literal("all"),
              Type.Literal("call"),
              Type.Literal("read"),
              Type.Literal("write"),
              Type.Literal("address"),
              Type.Literal("method_ref"),
            ],
            {
              description:
                'Optional. For references only. Defaults to "all". Filter by call, read, write, address, or method_ref. The call filter includes constructor calls.',
            },
          ),
        ),
        limit: Type.Optional(
          Type.Integer({
            minimum: 1,
            description:
              "Optional. Maximum matches shared across assemblies for search and strings. Counts groups or group fragments for references and callees, result rows for derived, or body lines for members, decompile and il. Headers do not count. Defaults to 400. The 49,152-byte output limit may shorten a page.",
          }),
        ),
        offset: Type.Optional(
          Type.Integer({
            minimum: 0,
            description:
              "Optional. Skip matches for search or strings, groups or group fragments for references or callees, result rows for derived, or body lines for members, decompile or il. Defaults to 0. For continuation, use the exact next_offset.",
          }),
        ),
      },
      { additionalProperties: false },
    ),
    execute: (_id, params, _signal, _update, ctx) => inspector()(params, ctx),
  });
}

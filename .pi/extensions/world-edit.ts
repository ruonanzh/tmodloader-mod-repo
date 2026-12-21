import assert from "node:assert/strict";
import { readFileSync, unlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { requirePlain } from "../lib/mod-artifacts.ts";
import { readEditProject, saveWorldEdits } from "../../tools/world/edit-store.mjs";
import type { NativeEditOperation } from "../../tools/world/edit-native.ts";

function isInt32(value: unknown): boolean {
  return typeof value === "number" && Number.isInteger(value) && value >= -2147483648 && value <= 2147483647;
}

function hasOperationShape(operation: Partial<NativeEditOperation> | null): boolean {
  return !!operation && (operation.layer === "tile" || operation.layer === "wall" || operation.layer === "liquid") &&
    [operation.x, operation.y, operation.width, operation.height].every(isInt32) &&
    (operation.id === null || isInt32(operation.id)) &&
    (operation.amount === undefined || isInt32(operation.amount));
}

export default function register(pi: ExtensionAPI) {
  pi.registerCommand("apply-world-edit", {
    handler: async (args, ctx) => {
      // The editor host checks the session binding before invoking this command.
      const match = /^(your_mods\/(?!\.\.?\/)[^\\/:\0\r\n]+\/(?:world|worlds\/[a-f0-9-]{36})\/project\.world\.json) ([a-zA-Z0-9_-]{1,128})$/.exec(args);
      assert.ok(match && match[0] === args, "Invalid world edit command");
      const [, relativeManifest, changeId] = match;
      const manifestPath = join(ctx.cwd, relativeManifest);
      const { manifest } = readEditProject(manifestPath);
      const file = join(dirname(manifestPath), "changes-" + changeId + ".json");
      const stat = requirePlain(file);
      if (!stat && manifest.lastEditorChangeId === changeId) {
        await saveWorldEdits({ manifestPath, changeId });
        return;
      }
      assert.ok(stat?.isFile() && stat.size <= 128 * 1024, "Invalid world edit request file");
      const text = readFileSync(file, "utf8");
      const request = JSON.parse(text);
      assert.ok(
        request?.version === 1 && request.changeId === changeId &&
        typeof request.baseRevision === "string" && /^[0-9a-f]{32}$/.test(request.baseRevision) &&
        Array.isArray(request.operations) && request.operations.length > 0 && request.operations.length <= 256 &&
        request.operations.every(hasOperationShape),
        "Invalid world edit request",
      );
      let accepted = false;
      try {
        await saveWorldEdits({
          manifestPath,
          changeId,
          baseRevision: request.baseRevision,
          operations: request.operations,
          onAccepted: () => { accepted = true; },
        });
      } finally {
        // Apply consumes accepted requests. The editor retains its draft on failure.
        if (accepted) {
          try {
            if (requirePlain(file)?.isFile() && readFileSync(file, "utf8") === text) unlinkSync(file);
          } catch {
            // Preserve the apply outcome if the temporary file cannot be removed.
          }
        }
      }
    },
  });
}

import assert from "node:assert/strict";
import { readFileSync, unlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { requirePlain } from "../../.pi/lib/mod-artifacts.ts";
import { readEditProject, saveWorldEdits } from "./edit-store.mjs";
import type { NativeEditOperation } from "./edit-native.ts";

function isInt32(value: unknown): boolean {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= -2147483648 &&
    value <= 2147483647
  );
}

function hasOperationShape(
  operation: Partial<NativeEditOperation> | null,
): boolean {
  return (
    !!operation &&
    (operation.layer === "tile" ||
      operation.layer === "wall" ||
      operation.layer === "liquid") &&
    [operation.x, operation.y, operation.width, operation.height].every(
      isInt32,
    ) &&
    (operation.id === null || isInt32(operation.id)) &&
    (operation.amount === undefined || isInt32(operation.amount))
  );
}

async function apply(args: string) {
  // The editor host checks the session binding before invoking this command.
  const match =
    /^(your_mods\/(?!\.\.?\/)[^\\/:\0\r\n]+\/(?:world|worlds\/[a-f0-9-]{36})\/project\.world\.json) ([a-zA-Z0-9_-]{1,128})$/.exec(
      args,
    );
  assert.ok(match && match[0] === args, "Invalid world edit command");
  const [, relativeManifest, changeId] = match;
  const manifestPath = join(process.cwd(), relativeManifest);
  const { manifest } = readEditProject(manifestPath);
  const file = join(dirname(manifestPath), "changes-" + changeId + ".json");
  const stat = requirePlain(file);
  if (!stat && manifest.lastEditorChangeId === changeId) {
    await saveWorldEdits({ manifestPath, changeId });
    return;
  }
  assert.ok(stat?.isFile(), "Invalid world edit request file");
  const text = readFileSync(file, "utf8");
  const request = JSON.parse(text);
  assert.ok(
    request?.version === 1 &&
      request.changeId === changeId &&
      typeof request.baseRevision === "string" &&
      /^[0-9a-f]{32}$/.test(request.baseRevision) &&
      Array.isArray(request.operations) &&
      request.operations.length > 0 &&
      request.operations.every(hasOperationShape),
    "Invalid world edit request",
  );
  let accepted = false;
  try {
    const saved = await saveWorldEdits({
      manifestPath,
      changeId,
      baseRevision: request.baseRevision,
      operations: request.operations,
      onAccepted: () => {
        accepted = true;
      },
    });
    if (saved?.verification.warnings?.length)
      process.stdout.write(saved.verification.warnings.join("\n"));
  } finally {
    // Apply consumes accepted requests. The editor retains its draft on failure.
    if (accepted) {
      try {
        if (requirePlain(file)?.isFile() && readFileSync(file, "utf8") === text)
          unlinkSync(file);
      } catch {
        // Preserve the apply outcome if the temporary file cannot be removed.
      }
    }
  }
}

try {
  const request = JSON.parse(process.argv[2]);
  if (request.action === "apply") {
    await apply(request.args);
  } else {
    assert.equal(request.action, "view");
    const { worldPreview } = await import("./view.ts");
    const { png, ...bounds } = await worldPreview(process.cwd(), request.args);
    process.stdout.write(
      JSON.stringify({ ...bounds, png: png.toString("base64") }),
    );
  }
} catch (error) {
  process.stderr.write(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}

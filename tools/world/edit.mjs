import { readEditProject, readWorkingWorld, saveWorldEdits } from "./edit-store.mjs";
import { worldEditorLink } from "./delivery.ts";

const opened = new WeakMap();

export async function open(manifestPath, { tmlDir, artifact, mod, signal } = {}) {
  if (typeof manifestPath !== "string" || !manifestPath.trim()) {
    throw new TypeError("Expected a project.world.json path");
  }
  const context = readEditProject(manifestPath);
  const world = await readWorkingWorld(context, signal);
  opened.set(world, {
    editorLink: worldEditorLink(context.workspace, context.file),
    manifestPath: context.file,
    baseRevision: context.revision,
    tmlDir, artifact, mod, signal,
  });
  return world;
}

export async function save(world) {
  const input = opened.get(world);
  if (!input) throw new TypeError("Expected a world returned by open");
  const { editorLink, saving, ...options } = input;
  if (saving) throw new Error("World is already saving");
  input.saving = true;
  try {
    const { revision, ...result } = await saveWorldEdits({ ...options, raw: world });
    input.baseRevision = revision;
    console.log(editorLink);
    return { ...result, editorLink };
  } finally {
    input.saving = false;
  }
}

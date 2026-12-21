import { readEditProject, readWorkingWorld, saveWorldEdits } from "./edit-store.mjs";

const opened = new WeakMap();

export async function open(manifestPath, { tmlDir, artifact, signal } = {}) {
  if (typeof manifestPath !== "string" || !manifestPath.trim()) {
    throw new TypeError("Expected a project.world.json path");
  }
  const context = readEditProject(manifestPath);
  const world = await readWorkingWorld(context, signal);
  opened.set(world, { manifestPath: context.file, baseRevision: context.revision, tmlDir, artifact, signal });
  return world;
}

export async function save(world) {
  const input = opened.get(world);
  if (!input) throw new TypeError("Expected a world returned by open");
  if (input.state === "saving") throw new Error("World is already saving");
  if (input.state === "saved") throw new Error("World has already saved");
  input.state = "saving";
  try {
    const result = await saveWorldEdits({ ...input, raw: world });
    input.state = "saved";
    return result;
  } catch (error) {
    input.state = undefined;
    throw error;
  }
}

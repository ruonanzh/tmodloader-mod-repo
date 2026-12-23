import { readEditProject, readWorkingWorld, saveWorldEdits } from "./edit-store.mjs";
import { worldEditorLink } from "./delivery.ts";
import { readModLayer, writeModLayer } from "./twld.mjs";

const opened = new WeakMap();

export async function open(manifestPath, { tmlDir, artifact, mod, signal } = {}) {
  if (typeof manifestPath !== "string" || !manifestPath.trim()) {
    throw new TypeError("Expected a project.world.json path");
  }
  const context = readEditProject(manifestPath);
  const world = await readWorkingWorld(context, signal);
  const { width, height } = world.wld.worldTiles.tiles;
  // Decode a layer only when a script first reads it.
  const layers = {};
  for (const [key, layer] of [["modTiles", "tile"], ["modWalls", "wall"]]) {
    Object.defineProperty(world, key, {
      get: () => layers[layer] ??= readModLayer(world.twld.tiles, layer, width, height),
    });
  }
  opened.set(world, {
    layers,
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
  const { editorLink, saving, layers, ...options } = input;
  if (saving) throw new Error("World is already saving");
  input.saving = true;
  try {
    const { width, height } = world.wld.worldTiles.tiles;
    for (const [layer, cells] of Object.entries(layers))
      writeModLayer(world.twld.tiles, layer, cells, width, height);
    const { revision, ...result } = await saveWorldEdits({ ...options, raw: world });
    input.baseRevision = revision;
    for (const warning of result.verification.warnings ?? []) console.warn("WARN: " + warning);
    console.log(editorLink);
    return { ...result, editorLink };
  } finally {
    input.saving = false;
  }
}

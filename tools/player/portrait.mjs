import { stat } from "node:fs/promises";
import { resolve } from "node:path";
import { encodePng } from "../../.pi/lib/art-png.ts";
import { renderBody } from "./body.mjs";
import { resolveGear } from "./gear.mjs";
import { openTextureReader } from "./xnb.mjs";

function isItem(item) {
  return item && (item.stack ?? 1) > 0 && (item.id > 0 || item.mod);
}

export async function portrait(summary, { contentDir }) {
  if (
    typeof contentDir !== "string" ||
    !contentDir.trim() ||
    /[\r\n]/.test(resolve(contentDir))
  ) {
    throw Error("Pass the Terraria Content directory as contentDir.");
  }
  const bare = resolveGear({ ...summary, armor: [] });
  const gear = resolveGear(summary);
  const warnings = new Set(gear.warnings);
  if (
    summary.armor?.some(
      (item) =>
        isItem(item) &&
        ((item.slot >= 3 && item.slot <= 9) ||
          (item.slot >= 13 && item.slot <= 19)),
    )
  ) {
    warnings.add(
      "Accessories and vanity accessories are omitted from the portrait.",
    );
  }
  if (summary.miscEquips?.some(isItem)) {
    warnings.add("Miscellaneous equipment is omitted from the portrait.");
  }
  if (summary.dye?.some(isItem) || summary.miscDyes?.some(isItem)) {
    warnings.add("Dyes are omitted from the portrait.");
  }

  const reader = openTextureReader();
  const textures = new Map();

  async function load(name) {
    if (!/^(?:[A-Za-z0-9_]+\/)*[A-Za-z0-9_]+$/.test(name)) {
      throw Error("Invalid portrait texture name: " + name);
    }
    const path = resolve(contentDir, "Images", name + ".xnb");
    try {
      if (!(await stat(path)).isFile())
        throw Error("Expected a texture file: " + path);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      warnings.add("Missing portrait texture: " + name + ".");
      return null;
    }
    const { clipped, ...texture } = await reader.read(path, name);
    if (clipped)
      warnings.add("Some colors could not be fully restored in " + name + ".");
    return texture;
  }

  function read(name) {
    if (!textures.has(name)) textures.set(name, load(name));
    return textures.get(name);
  }

  try {
    const base = encodePng(await renderBody(summary, bare, read));
    const equipped =
      gear.head || gear.body || gear.legs
        ? encodePng(await renderBody(summary, gear, read))
        : Buffer.from(base);
    return { base, equipped, warnings: [...warnings] };
  } finally {
    await reader.close();
  }
}

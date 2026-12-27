import { vanillaImagePath } from "../../.pi/lib/game-paths.ts";
import { resolve } from "node:path";
import { encodePng } from "../../.pi/lib/art-png.ts";
import { renderBody } from "./body.mjs";
import { resolveGear } from "./gear.mjs";
import { openTextureReader } from "./xnb.mjs";

function isItem(item) {
  return item && (item.stack ?? 1) > 0 && (item.id > 0 || item.mod);
}

export async function portrait(summary, { contentDir, contentDirs = [contentDir] }) {
  if (
    !contentDirs.length || contentDirs.some(dir =>
      typeof dir !== "string" || !dir.trim() || /[\r\n]/.test(resolve(dir)))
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

  let reader;
  const textures = new Map();

  async function load(name) {
    if (!/^(?:[A-Za-z0-9_]+\/)*[A-Za-z0-9_]+$/.test(name)) {
      throw Error("Invalid portrait texture name: " + name);
    }
    try {
      const path = vanillaImagePath(contentDirs, name);
      if (!path) {
        warnings.add("Missing portrait texture: " + name + ".");
        return null;
      }
      reader ??= Promise.resolve().then(openTextureReader);
      const { clipped, ...texture } = await (await reader).read(path, name);
      if (clipped)
        warnings.add("Some colors could not be fully restored in " + name + ".");
      return texture;
    } catch (error) {
      const message = error.code === "ENOENT" ? "Missing portrait texture" : "Unavailable portrait texture";
      warnings.add(message + ": " + name + ".");
      return null;
    }
  }

  function read(name) {
    if (!textures.has(name)) textures.set(name, load(name));
    return textures.get(name);
  }

  async function frame(loadout) {
    try {
      const image = await renderBody(summary, loadout, read);
      if (image.rgba.some((value, index) => index % 4 === 3 && value)) return encodePng(image);
    } catch (error) {
      if (!error.message.startsWith("MISSING_PORTRAIT_TEXTURE:")) throw error;
    }
  }

  const hasGear = gear.head || gear.body || gear.legs;
  let base, equipped;
  try {
    [base, equipped] = await Promise.all([frame(bare), hasGear ? frame(gear) : undefined]);
  } finally {
    await Promise.allSettled(textures.values());
    await (await reader?.catch(() => undefined))?.close();
  }
  return { base, equipped: hasGear ? equipped : base && Buffer.from(base), warnings: [...warnings] };
}

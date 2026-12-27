import { parentPort, workerData } from "node:worker_threads";
import { renderBody } from "./body.mjs";
import { openTextureReader } from "./xnb.mjs";
import {
  readPaths,
  vanillaContentDirs,
  vanillaImagePath,
} from "../../.pi/lib/game-paths.ts";
import { overlay } from "../../.pi/lib/art-wear.ts";
import { decodePng, encodePng } from "../../.pi/lib/art-png.ts";
import { newImage, blitNearest } from "../../.pi/lib/static-art.ts";

// Neutral starter appearance, independent of the player's saves.
const starter = {
  skinVariant: 0,
  hair: 0,
  skinColor: "#e99361",
  hairColor: "#7f4829",
  eyeColor: "#437f95",
  shirtColor: "#4c8abe",
  underShirtColor: "#991b21",
  pantsColor: "#26334a",
  shoeColor: "#543931",
};

export async function tryOn(parts, read) {
  const { head, body, legs, back, wings } = parts;
  const gear = {
    head: head && { texture: "head" },
    body: body && { texture: "body", composite: true },
    legs: legs && { texture: "legs" },
    features: { hairMode: "hide", missingArm: true },
  };
  const base = await renderBody(starter, {}, read);
  const equipped = await renderBody(
    starter,
    gear,
    (name) => parts[name] ?? read(name),
  );
  const wingHeight = wings ? Math.floor(wings.height / 4) : 0;
  if (wings && !wingHeight) throw Error("INVALID_PREVIEW");
  // Center a 40 x 56 body frame. PlayerDrawLayers draws backpacks, wings,
  // then the body. The standard wing origin is 9 px left and 5 px down.
  const cx = Math.max(40, wings ? Math.ceil(wings.width / 2) + 10 : 0);
  const cy = Math.max(36, Math.ceil(wingHeight / 2) + 6);
  const size = [2 * cx, 2 * cy];
  const x = cx - 20,
    y = cy - 28;
  function compose(player, index) {
    const layers = [];
    if (index !== undefined) {
      if (back)
        layers.push({
          frame: 1,
          crop: [0, 0, Math.min(40, back.width), Math.min(56, back.height)],
          offset: [x, y],
        });
      if (wings)
        layers.push({
          frame: 2,
          crop: [0, index * wingHeight, wings.width, wingHeight],
          offset: [
            cx - 9 - Math.floor(wings.width / 2),
            cy + 5 - Math.floor(wingHeight / 2),
          ],
        });
    }
    // The portrait panel places the body frame at (9, 6).
    layers.push({ frame: 0, offset: [x - 9, y - 6] });
    return overlay(size, layers, [player, back, wings]);
  }
  const bare = compose(base);
  const frames = Array.from({ length: wings ? 4 : 1 }, (_, index) => {
    const right = compose(equipped, index);
    return [right, overlay(size, [{ frame: 0, flip: true }], [right])];
  });
  return { bare, frames };
}

async function preview({ cwd, images }) {
  const dirs = vanillaContentDirs(readPaths(cwd));
  const parts = Object.fromEntries(
    Object.entries(images).map(([slot, bytes]) => [
      slot,
      decodePng(Buffer.from(bytes)),
    ]),
  );
  const reader = openTextureReader();
  const cache = new Map();
  function read(name) {
    const path = vanillaImagePath(dirs, name);
    if (!path) throw Error("INPUT_NOT_FOUND");
    if (!cache.has(name)) cache.set(name, reader.read(path, name));
    return cache.get(name);
  }
  try {
    const { bare, frames } = await tryOn(parts, read);
    const strip = newImage(bare.width * 12, bare.height * 4);
    [bare, ...frames[parts.wings ? 2 : 0]].forEach((image, i) =>
      blitNearest(strip, image, i * bare.width * 4, 0, 4),
    );
    return {
      bare: encodePng(bare),
      frames: frames.map((pair) => pair.map((image) => encodePng(image))),
      strip: encodePng(strip),
    };
  } finally {
    await reader.close();
  }
}

if (parentPort && workerData?.images) {
  try {
    parentPort.postMessage(await preview(workerData));
  } catch (error) {
    parentPort.postMessage({ error: error.message });
  }
}

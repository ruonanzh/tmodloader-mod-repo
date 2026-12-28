import { parentPort, workerData } from "node:worker_threads";
import { bodyPose, renderBody } from "./body.mjs";
import { openTextureReader } from "./xnb.mjs";
import {
  readPaths,
  vanillaContentDirs,
  vanillaImagePath,
} from "../../.pi/lib/game-paths.ts";
import { overlay } from "../../.pi/lib/art-wear.ts";
import { decodePng, encodePng } from "../../.pi/lib/art-png.ts";
import { newImage, blitNearest, cropPixels } from "../../.pi/lib/static-art.ts";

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

export async function tryOn(parts, read, pose = 0) {
  const { head, body, legs, back, wings } = parts;
  const gear = {
    head: head && { texture: "head" },
    body: body && { texture: "body", composite: true },
    legs: legs && { texture: "legs" },
    features: { hairMode: "hide", missingArm: true },
  };
  const base = await renderBody(starter, {}, read, pose);
  const equipped = await renderBody(
    starter,
    gear,
    (name) => parts[name] ?? read(name),
    pose,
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
      if (back && pose * 56 < back.height)
        layers.push({
          frame: 1,
          crop: [
            0,
            pose * 56,
            Math.min(40, back.width),
            Math.min(56, back.height - pose * 56),
          ],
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

export async function inspectionImages(parts, { bare, frames }) {
  const index = parts.wings ? 2 : 0;
  const pieces = [];
  for (const [slot, image] of Object.entries(parts)) {
    if (slot === "body") {
      // Reuse the standing torso, shoulder and arm order with transparent player layers.
      const empty = newImage(1, 1);
      const torso = await renderBody(
        starter,
        { body: { texture: "body", composite: true } },
        (name) => (name === "body" ? image : empty),
      );
      pieces.push(cropPixels(torso, [9, 6, 40, 56]));
    } else if (slot === "wings") {
      const h = Math.floor(image.height / 4);
      pieces.push(cropPixels(image, [0, index * h, image.width, h]));
    } else {
      const frame = newImage(40, 56);
      blitNearest(
        frame,
        cropPixels(image, [
          0,
          0,
          Math.min(image.width, 40),
          Math.min(image.height, 56),
        ]),
        0,
        0,
        1,
      );
      pieces.push(frame);
    }
  }
  return {
    equipment: strip(pieces),
    comparison: strip([bare, frames[index][0]]),
  };
}

function strip(images) {
  const zoom = 4;
  const width = images.reduce((sum, i) => sum + i.width, 0);
  const height = Math.max(...images.map((i) => i.height));
  const result = newImage(width * zoom, height * zoom);
  let left = 0;
  for (const image of images) {
    blitNearest(
      result,
      image,
      left,
      Math.floor((height - image.height) / 2) * zoom,
      zoom,
    );
    left += image.width * zoom;
  }
  return encodePng(result);
}

// Stack both views in one PNG. The card mirrors the equipped view for left.
async function motionStrip(parts, read, idle) {
  const { width, height } = idle.bare;
  const count = parts.wings ? 24 : 20;
  const strip = newImage(width * count, height * 2);
  const cells = [];
  let jump;
  for (let i = 0; i < count; i++) {
    const pose = i < 20 ? i : 5;
    const view =
      i === 0 ? idle : i >= 20 ? jump : await tryOn(parts, read, pose);
    if (i === 5) jump = view;
    const wing = parts.wings ? (i === 0 ? 2 : i % 4) : 0;
    blitNearest(strip, view.bare, width * i, 0, 1);
    blitNearest(strip, view.frames[wing][0], width * i, height, 1);
    cells.push({
      Head: [pose],
      Back: [pose],
      Legs: [pose < 5 ? 0 : pose],
      Wings: [wing],
      Body: Object.values(bodyPose(pose)).map(({ col, row }) => row * 9 + col),
    });
  }
  return { strip: encodePng(strip), cells };
}

async function preview({ cwd, images, mount }) {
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
    if (mount) return await mountPreview(parts, read, mount);
    const idle = await tryOn(parts, read);
    return {
      bare: encodePng(idle.bare),
      ...(await motionStrip(parts, read, idle)),
      ...(await inspectionImages(parts, idle)),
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

// Mount.Draw centers each cell including its two trailing spacing rows.
// PlayerDrawSet raises the rider, while Mount.Draw cancels that shift.
export async function mountPreview(parts, read, options) {
  const {
    frames = 1,
    heightBoost = 0,
    bodyFrame = 3,
    playerYOffsets = 0,
    xOffset = 1,
    yOffset = 4,
    actions = {},
  } = options;
  const entries = Object.entries(parts);
  const { width: w, height } = entries[0][1];
  const h = height / frames;
  const offsets = Array.isArray(playerYOffsets)
    ? playerYOffsets
    : Array(frames).fill(playerYOffsets);
  const sequences = Object.entries(actions).map(([label, frames]) => ({
    label,
    frames,
  }));
  if (
    !Number.isInteger(h) ||
    h <= 2 ||
    offsets.length !== frames ||
    entries.some(([, im]) => im.width !== w || im.height !== height) ||
    sequences.some(
      (s) =>
        !Array.isArray(s.frames) ||
        !s.frames.length ||
        s.frames.some((i) => !Number.isInteger(i) || i < 0 || i >= frames),
    )
  )
    throw Error("INVALID_PREVIEW");
  if (!sequences.length)
    sequences.push({
      label: "Animation",
      frames: Array.from({ length: frames }, (_, i) => i),
    });
  const first = sequences[0].frames[0];
  const base = await renderBody(starter, {}, read);
  const rider = await renderBody(starter, {}, read, bodyFrame, 6);
  // Measure both sprites from the player's feet. The default hitbox is 42 px high.
  const top = Math.floor(yOffset - Math.floor((42 + heightBoost) / 2) - h / 2);
  const cx = Math.max(56, Math.ceil(w / 2) + Math.abs(xOffset) + 4);
  const bottom = Math.max(87, 62 + Math.max(...offsets), 4 - top);
  const size = [
    cx * 2,
    bottom + Math.max(13, 12 - Math.min(...offsets), top + h + 2),
  ];
  const at = (dy) => [cx - 29, bottom - 58 - dy];
  const bare = overlay(size, [{ offset: at(0) }], [base]);
  const film = newImage(size[0] * frames, size[1] * 3);
  const cells = [];
  let comparison, equipment;
  for (let i = 0; i < frames; i++) {
    const pieces = entries.map(([, im]) =>
      cropPixels(im, [0, i * h, w, h - 2]),
    );
    const offset = [cx + xOffset - Math.floor(w / 2), bottom + top];
    const layers = entries.map((_, frame) => ({ frame, offset }));
    const front = entries.filter(([slot]) => slot.startsWith("back")).length;
    const mount = overlay(size, layers, pieces);
    layers.splice(front, 0, { frame: pieces.length, offset: at(offsets[i]) });
    const mounted = overlay(size, layers, [...pieces, rider]);
    blitNearest(film, bare, i * size[0], 0, 1);
    blitNearest(film, mount, i * size[0], size[1], 1);
    blitNearest(film, mounted, i * size[0], size[1] * 2, 1);
    cells.push(
      Object.fromEntries(
        entries.map(([slot]) => [slot[0].toUpperCase() + slot.slice(1), [i]]),
      ),
    );
    if (i === first) {
      equipment = strip(pieces);
      comparison = strip([bare, mounted]);
    }
  }
  return {
    bare: encodePng(bare),
    strip: encodePng(film),
    cells,
    equipment,
    comparison,
    sequences,
  };
}

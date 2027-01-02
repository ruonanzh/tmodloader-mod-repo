import { parentPort, workerData } from "node:worker_threads";
import { renderBody } from "./body.mjs";
import { openTextureReader } from "./xnb.mjs";
import {
  readPaths,
  vanillaContentDirs,
  vanillaImagePath,
} from "../../.pi/lib/game-paths.ts";
import { bottomMargin, previewStrip } from "../../.pi/lib/art-context.ts";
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

// Main.OffsetsPlayerOffhand, in body frame order.
const offhand = [
  [14, 20],
  [14, 20],
  [14, 20],
  [14, 18],
  [14, 20],
  [16, 4],
  [16, 16],
  [18, 14],
  [18, 14],
  [18, 14],
  [16, 16],
  [16, 16],
  [16, 16],
  [16, 16],
  [14, 14],
  [14, 14],
  [12, 14],
  [14, 16],
  [16, 16],
  [16, 16],
];
const movingBalloon = (parts) => parts.balloon?.height === 224;
const layerFrame = (parts, i) =>
  i === 0 && parts.wings ? 2 : parts.wings || movingBalloon(parts) ? i % 4 : 0;

export async function tryOn(parts, read, pose = 0, appearance = {}) {
  const { hairStyle = 1, hairMode = "hide", ...colors } = appearance;
  const summary = { ...starter, ...colors, hair: hairStyle - 1 };
  const replacements = {
    ...parts,
    [`Player_Hair_${hairStyle}`]: parts.hair,
    [`Player_HairAlt_${hairStyle}`]: parts.hairAlt,
  };
  const crops = new Map();
  const animated = movingBalloon(parts);
  const { head, body, legs, back, wings } = parts;
  const gear = {
    head: head && { texture: "head" },
    body: body && { texture: "body", composite: true },
    legs: legs && { texture: "legs" },
    features: { hairMode, missingArm: true },
    accessories: parts,
    onLayer(image, crop = {}) {
      if (!crops.has(image)) crops.set(image, []);
      crops.get(image).push(crop);
    },
  };
  const base = await renderBody(summary, {}, read, pose);
  const equipped = await renderBody(
    summary,
    gear,
    (name) => replacements[name] ?? read(name),
    pose,
  );
  // Use the same pose for the original-layer view even if armor covers the shirt.
  const hidden = Object.entries(parts).filter(
    ([name, image]) => name.startsWith("Player_") && !crops.has(image),
  );
  if (hidden.length) {
    const uncovered = Object.fromEntries(hidden);
    const blank = newImage(1, 1);
    await renderBody(summary, { onLayer: gear.onLayer }, name => uncovered[name] ?? blank, pose);
  }
  const wingHeight = wings ? Math.floor(wings.height / 4) : 0;
  if (wings && !wingHeight) throw Error("INVALID_PREVIEW");
  // Center a 40 x 56 body frame. PlayerDrawLayers draws backpacks, wings,
  // then the body. The standard wing origin is 9 px left and 5 px down.
  const cx = Math.max(
    40,
    animated ? parts.balloon.width - 22 : 0,
    wings ? Math.ceil(wings.width / 2) + 10 : 0,
  );
  const cy = Math.max(animated ? 50 : 36, Math.ceil(wingHeight / 2) + 6);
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
    if (parts.balloon && index !== undefined) {
      const [hx, hy] = offhand[pose];
      layers.push({
        frame: 3,
        crop: [0, (animated ? index : pose) * 56, parts.balloon.width, 56],
        offset: animated ? [x + hx - 20, y + hy - 24] : [x, y],
      });
    }
    // The portrait panel places the body frame at (9, 6).
    layers.push({ frame: 0, offset: [x - 9, y - 6] });
    return overlay(size, layers, [player, back, wings, parts.balloon]);
  }
  const bare = compose(base);
  const frames = Array.from(
    { length: wings || animated ? 4 : 1 },
    (_, index) => {
      const right = compose(equipped, index);
      return [right, overlay(size, [{ frame: 0, flip: true }], [right])];
    },
  );
  return { bare, frames, crops, pose, summary };
}

export async function inspectionImages(
  parts,
  { bare, frames, crops, pose },
) {
  const index = layerFrame(parts, pose);
  const pieces = [];
  for (const [slot, image] of Object.entries(parts)) {
    if (slot === "wings" || (slot === "balloon" && movingBalloon(parts))) {
      const h = Math.floor(image.height / 4);
      pieces.push(cropPixels(image, [0, index * h, image.width, h]));
    } else if (image.width === 360) {
      const layers = (crops.get(image) ?? []).map(({ col = 0, row = 0 }) => ({
        frame: 0,
        crop: [col * 40, row * 56, 40, 56],
      }));
      pieces.push(overlay([40, 56], layers, [image]));
    } else {
      const frame = newImage(image.width, 56);
      const row = crops.get(image)?.[0]?.row ??
        (slot === "hair" || slot === "hairAlt" ? Math.max(0, pose - 6) : pose);
      const y = row * 56;
      if (y < image.height)
        blitNearest(
          frame,
          cropPixels(image, [0, y, image.width, Math.min(image.height - y, 56)]),
          0,
          0,
          1,
        );
      pieces.push(frame);
    }
  }
  return { ...characterPreview(pieces, bare, frames[index][0]), layerFrame: index };
}

function characterPreview(pieces, bare, character, groundY) {
  const layers = previewStrip(pieces);
  let views = [bare, character];
  if (groundY !== undefined) {
    const size = [bare.width, bare.height];
    const stage = newImage(...size);
    const stride = bare.width * 4;
    stage.rgba.fill(Buffer.from("a6bed2ff", "hex"), 0, groundY * stride);
    stage.rgba.fill(
      Buffer.from("809786ff", "hex"),
      groundY * stride,
      (groundY + 2) * stride,
    );
    stage.rgba.fill(Buffer.from("694b37ff", "hex"), (groundY + 2) * stride);
    views = views.map((view) =>
      overlay(size, [{ frame: 0 }, { frame: 1 }], [stage, view]),
    );
  }
  const pair = previewStrip(views);
  return {
    equipment: layers.image,
    comparison: pair.image,
    zoom: [layers.zoom, pair.zoom],
    character: previewStrip([character]).image,
  };
}

// Stack both views in one PNG. The card mirrors the equipped view for left.
async function motionStrip(parts, read, idle, appearance) {
  const { width, height } = idle.bare;
  const balloonStart = parts.wings ? 24 : 20;
  const count = balloonStart + (movingBalloon(parts) ? 4 : 0);
  const strip = newImage(width * count, height * 2);
  const cells = [];
  let jump;
  for (let i = 0; i < count; i++) {
    const pose = i < 20 ? i : i < balloonStart ? 5 : 0;
    const view =
      pose === 0
        ? idle
        : i >= 20
          ? jump
          : await tryOn(parts, read, pose, appearance);
    if (i === 5) jump = view;
    const wing = layerFrame(parts, i);
    blitNearest(strip, view.bare, width * i, 0, 1);
    blitNearest(strip, view.frames[wing][0], width * i, height, 1);
    const used = {
      Back: [pose],
      Wings: [wing],
      Balloon: [movingBalloon(parts) ? wing : pose],
    };
    for (const [name, image] of Object.entries(parts)) {
      const key = name[0].toUpperCase() + name.slice(1);
      const crops = view.crops.get(image);
      if (crops)
        used[key] = [
          ...new Set(
            crops.map(({ col = 0, row = 0 }) =>
              image.width === 360 ? row * 9 + col : row,
            ),
          ),
        ];
      else used[key] ??= name === "hair" || name === "hairAlt" ? [Math.max(0, pose - 6)] : [];
    }
    cells.push(used);
  }
  return { strip: encodePng(strip), cells };
}

async function preview({ cwd, images, mount, appearance, frame }) {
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
    const idle = await tryOn(parts, read, frame ?? 0, appearance);
    if (frame !== undefined) return await inspectionImages(parts, idle);
    return {
      bare: encodePng(idle.bare),
      ...(await motionStrip(parts, read, idle, appearance)),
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
    onGround = false,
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
  const margin = onGround ? bottomMargin(bare) : undefined;
  const groundY = margin === undefined ? undefined : bare.height - margin;
  const film = newImage(size[0] * frames, size[1] * 3);
  const cells = [];
  let inspection;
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
      inspection = characterPreview(pieces, bare, mounted, groundY);
    }
  }
  return {
    bare: encodePng(bare),
    strip: encodePng(film),
    cells,
    ...inspection,
    sequences,
    groundY,
  };
}

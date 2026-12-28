import { decodePng, encodePng, type PngImage } from "./art-png.ts";
import { blitNearest, newImage, resizeNearest } from "./static-art.ts";
import type { ItemScenes } from "./item-scenes.ts";

export type ArtView = { caption: string; image: Buffer };

// All cells have the same dimensions. Prefer a single row at 2x or more.
// Wrap long sequences before reducing below 1x. Never drop a frame.
export function previewGrid(frames: PngImage[], maxZoom: number) {
  const { width, height } = frames[0];
  const count = frames.length;
  let columns = 1,
    scale = 0;
  for (let c = count; c >= 1; c--) {
    const rows = Math.ceil(count / c);
    const fit = Math.min(maxZoom, 768 / (width * c), 512 / (height * rows));
    const zoom = fit >= 1 ? Math.floor(fit) : fit;
    if (zoom > scale) {
      columns = c;
      scale = zoom;
    }
    if (rows === 1 && zoom >= 2) break;
  }
  const rows = Math.ceil(count / columns);
  const w = Math.max(1, Math.floor(width * scale)),
    h = Math.max(1, Math.floor(height * scale));
  const gap = (span: number, n: number) =>
    n === 1 ? 0 : Math.max(0, Math.min(8, Math.floor(span / (n - 1))));
  const dx = w + gap(768 - columns * w, columns),
    dy = h + gap(512 - rows * h, rows);
  const canvas = newImage(dx * (columns - 1) + w, dy * (rows - 1) + h);
  frames.forEach((frame, i) => {
    const src = scale < 1 ? resizeNearest(frame, w, h) : frame;
    blitNearest(
      canvas,
      src,
      (i % columns) * dx,
      Math.floor(i / columns) * dy,
      Math.max(1, scale),
    );
  });
  const zoom = scale >= 1 ? scale + "×" : "";
  const order =
    rows > 1
      ? "\nRead each row from left to right, then continue from top to bottom."
      : "";
  const reduction = zoom
    ? ""
    : "Reduced preview. Each frame is " +
      w +
      " × " +
      h +
      " px in this preview.";
  return { image: encodePng(canvas), zoom, order, reduction, w, h };
}

export function animationPreview(frames: PngImage[], video = false): ArtView[] {
  const { image, zoom, order, reduction } = previewGrid(frames, video ? 3 : 4);
  const scale = zoom ? " at " + zoom : "";
  const label = video ? "game frames" : "frames";
  const check = video
    ? "Check for clipping and unintended shifts."
    : "Check for unintended changes in size or position.";
  return [
    {
      image,
      caption: [
        reduction,
        `All ${label}${scale}, in playback order.${order}`,
        check,
      ]
        .filter(Boolean)
        .join("\n"),
    },
  ];
}

export function itemPreview(
  scenes: ItemScenes | null | undefined,
  png: Buffer,
  food?: Buffer[],
): ArtView[] {
  if (!scenes || (food && (!scenes.right || !scenes.plate))) {
    const { image, zoom, order, w, h } = previewGrid(
      (food ?? [png]).map((b) => decodePng(b)),
      4,
    );
    const size = zoom ? zoom + " zoom" : w + " × " + h + " px";
    const caption =
      "Game textures unavailable.\n" +
      (food
        ? "Food sprites at " +
          size +
          ".\nLeft to right: inventory and world, held, plated." +
          order
        : "Finished item PNG at " + size + ".");
    return [{ caption, image }];
  }
  const parts = food
    ? [scenes.slot, scenes.right!, scenes.plate!]
    : [scenes.slot, scenes.world];
  const scale = 2;
  const image = strip(
    parts.map((s) => s.finished),
    scale,
  );
  const zoom = scale + "×";
  const caption = food
    ? "Offline food preview at " +
      zoom +
      " zoom.\nLeft to right: inventory icon, food in the player's hand, food on the platter.\nCheck the position in the hand and on the platter."
    : "Offline item preview at " +
      zoom +
      " zoom.\nLeft: inventory slot. Right: world drop.\nCheck the visible size and empty space around the item.";
  return [{ caption, image }];
}

function strip(buffers: Buffer[], scale: number) {
  const parts = buffers.map((b) => decodePng(b));
  const canvas = newImage(
    parts.reduce((n, p) => n + p.width * scale, 8 * (parts.length - 1)),
    Math.max(...parts.map((p) => p.height)) * scale,
  );
  let x = 0;
  for (const p of parts) {
    blitNearest(
      canvas,
      p,
      x,
      Math.floor((canvas.height - p.height * scale) / 2),
      scale,
    );
    x += p.width * scale + 8;
  }
  return encodePng(canvas);
}

export function terrainPreview(
  views: { shapes: Buffer; surface: Buffer; dirt: Buffer },
  kind: "block" | "grass" | "wall",
): ArtView[] {
  const { shapes, surface, dirt } = views;
  const image = strip([shapes, surface, dirt], 1);
  const caption = {
    block:
      "Left to right: block connections, continuous surface, contact with dirt.\nCheck for gaps at corners and seams between tiles.",
    grass:
      "Left to right: grass edges, flat ground, a hill.\nCheck that the grass follows the surface around corners.",
    wall: "Left to right: wall connections, continuous surface, window opening.\nCheck the seams and the edges around the opening.",
  }[kind];
  return [
    { image, caption: "Offline " + kind + " preview at 1×.\n" + caption },
  ];
}

export function furniturePreview(
  frames: PngImage[],
  states: string[],
): ArtView[] {
  const { image, zoom, order, reduction } = previewGrid(frames, 4);
  const multiple = frames.length > 1;
  const captions = [
    "Offline furniture preview" + (zoom ? " at " + zoom + " zoom." : "."),
    reduction,
    multiple ? "States in display order:" + order : "",
    ...states.map((name, i) => (multiple ? i + 1 + ". " + name : name)),
    multiple
      ? "Check the appearance and alignment across states."
      : "Check the appearance and proportions.",
  ];
  return [{ image, caption: captions.filter(Boolean).join("\n") }];
}

import { decodePng, encodePng, type PngImage } from "./art-png.ts";
import { blitNearest, newImage, resizeNearest } from "./static-art.ts";
import type { ItemScenes } from "./item-scenes.ts";

export type ArtView = { caption: string; image: Buffer };

const previewEdge = 1600;

// Scale the complete layout, never the individual sprites in it.
export function previewScale(
  width: number,
  height: number,
  maxWidth = previewEdge,
  maxHeight = maxWidth,
) {
  const fit = Math.min(maxWidth / width, maxHeight / height);
  return fit < 1
    ? fit
    : Math.min(Math.floor(fit), Math.ceil(256 / Math.min(width, height)));
}

// Both complete PNGs use the same scale. Reduce large inputs before allocating the strip.
export function imagePair(left: PngImage, right: PngImage) {
  const gap = 8;
  const scale = previewScale(
    left.width + right.width, Math.max(left.height, right.height),
    previewEdge - gap, previewEdge,
  );
  const fit = (image: PngImage) => scale < 1
    ? resizeNearest(image, Math.max(1, Math.floor(image.width * scale)),
        Math.max(1, Math.floor(image.height * scale)))
    : image;
  const a = fit(left), b = fit(right);
  const zoom = Math.max(1, scale);
  const previewWidth = (a.width + b.width) * zoom + gap;
  const previewHeight = Math.max(a.height, b.height) * zoom;
  const strip = newImage(previewWidth, previewHeight);
  for (const [part, x] of [[a, 0], [b, a.width * zoom + gap]] as const)
    blitNearest(strip, part, x, Math.floor((previewHeight - part.height * zoom) / 2), zoom);
  return { scale, previewWidth, previewHeight, imagePreview: encodePng(strip) };
}

export function zoomLabel(scale: number) {
  if (scale >= 1) return scale + "×";
  const percent = Math.round(scale * 100);
  return percent === 100 ? "<100%" : percent === 0 ? "<1%" : percent + "%";
}

// Minimize the longest edge before scaling. Drop spacing before shrinking pixels.
export function previewGrid(frames: PngImage[]) {
  const { width, height } = frames[0];
  const count = frames.length;
  let columns = 1;
  let shortest = Infinity;
  for (let c = count; c >= 1; c--) {
    const rows = Math.ceil(count / c);
    if (Math.ceil(count / rows) < c) continue;
    const edge = Math.max(width * c, height * rows);
    if (edge < shortest) {
      columns = c;
      shortest = edge;
    }
  }
  const rows = Math.ceil(count / columns);
  const scale = previewScale(width * columns, height * rows);
  const w = Math.max(1, Math.floor(width * scale)),
    h = Math.max(1, Math.floor(height * scale));
  const gap = (span: number, n: number) =>
    n === 1 ? 0 : Math.max(0, Math.min(8, Math.floor(span / (n - 1))));
  const dx = w + gap(previewEdge - columns * w, columns),
    dy = h + gap(previewEdge - rows * h, rows);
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
  const zoom = zoomLabel(scale);
  const order =
    rows > 1
      ? "\nRead each row from left to right, then continue from top to bottom."
      : "";
  const reduction =
    scale >= 1
      ? ""
      : "Reduced preview. Each frame is " +
        w +
        " × " +
        h +
        " px in this preview.";
  return { image: encodePng(canvas), zoom, order, reduction, w, h };
}

export function bottomMargin({ width, height, rgba }: PngImage) {
  for (let i = rgba.length - 1; i >= 0; i -= 4) {
    if (rgba[i]) return height - 1 - Math.floor(i / (width * 4));
  }
}

export function animationMargins(frames: PngImage[]) {
  const margins = frames.map(bottomMargin);
  const visible = margins.filter((value) => value !== undefined);
  if (!visible.length) return { caption: "", range: "", baseline: 0 };
  const min = Math.min(...visible);
  const max = Math.max(...visible);
  const range = min === max ? String(min) : `${min}–${max}`;
  const first = margins[0];
  return {
    range,
    baseline: first ?? visible[0],
    caption: `Bottom transparent margin: ${range} px.` +
      (first === undefined ? "" : `\nFrame 0: ${first} px below the visible sprite.`),
  };
}

export function animationPreview(
  frames: PngImage[],
  video = false,
  margins = video ? animationMargins(frames).caption : "",
): ArtView[] {
  const { image, zoom, order, reduction } = previewGrid(frames);
  const label = video ? "game frames" : "frames";
  const check = video
    ? "Check for clipping and unintended shifts."
    : "Check for unintended changes in size or position.";
  return [
    {
      image,
      caption: [
        margins,
        reduction,
        `All ${label} at ${zoom}, in playback order.${order}`,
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
    const { image, zoom, order, reduction } = previewGrid(
      (food ?? [png]).map((b) => decodePng(b)),
    );
    const size = zoom + " zoom";
    const caption =
      "Game textures unavailable.\n" +
      (food
        ? "Food sprites at " +
          size +
          ".\nLeft to right: inventory and world, held, plated." +
          order
        : "Finished item PNG at " + size + ".");
    return [
      { caption: [caption, reduction].filter(Boolean).join("\n"), image },
    ];
  }
  const parts = food
    ? [scenes.slot, scenes.right!, scenes.plate!]
    : [scenes.slot, scenes.world];
  const { image, zoom } = strip(parts.map((s) => s.finished));
  const caption = food
    ? "Offline food preview at " +
      zoom +
      " zoom.\nLeft to right: inventory icon, food in the player's hand, food on the platter.\nCheck the position in the hand and on the platter."
    : "Offline item preview at " +
      zoom +
      " zoom.\nLeft: inventory slot. Right: world drop.\nCheck the visible size and empty space around the item.";
  return [{ caption, image }];
}

function strip(buffers: Buffer[]) {
  return previewStrip(
    buffers.map((b) => decodePng(b)),
    8,
  );
}

export function previewStrip(parts: PngImage[], gap = 0) {
  const width = parts.reduce((n, p) => n + p.width, 0);
  const height = Math.max(...parts.map((p) => p.height));
  const spacing = gap * (parts.length - 1);
  const scale = previewScale(
    width,
    height,
    previewEdge - spacing,
    previewEdge,
  );
  const z = Math.max(1, scale);
  const canvas = newImage(width * z + spacing, height * z);
  let x = 0;
  for (const part of parts) {
    blitNearest(canvas, part, x, Math.floor((height - part.height) / 2) * z, z);
    x += part.width * z + gap;
  }
  const result =
    scale < 1
      ? resizeNearest(
          canvas,
          Math.max(1, Math.round(canvas.width * scale)),
          Math.max(1, Math.round(height * scale)),
        )
      : canvas;
  return { image: encodePng(result), zoom: zoomLabel(scale) };
}

export function terrainPreview(
  views: { shapes: Buffer; surface: Buffer; dirt: Buffer },
  kind: "block" | "grass" | "wall",
): ArtView[] {
  const { shapes, surface, dirt } = views;
  const { image, zoom } = strip([shapes, surface, dirt]);
  const caption = {
    block:
      "Left to right: block connections, continuous surface, contact with dirt.\nCheck for gaps at corners and seams between tiles.",
    grass:
      "Left to right: grass edges, flat ground, a hill.\nCheck that the grass follows the surface around corners.",
    wall: "Left to right: wall connections, continuous surface, window opening.\nCheck the seams and the edges around the opening.",
  }[kind];
  return [
    {
      image,
      caption: "Offline " + kind + " preview at " + zoom + ".\n" + caption,
    },
  ];
}

export function furniturePreview(
  frames: PngImage[],
  states: string[],
): ArtView[] {
  const { image, zoom, order, reduction } = previewGrid(frames);
  const multiple = frames.length > 1;
  const captions = [
    "Offline furniture preview at " + zoom + " zoom.",
    reduction,
    multiple ? "States in display order:" + order : "",
    ...states.map((name, i) => (multiple ? i + 1 + ". " + name : name)),
    multiple
      ? "Check the appearance and alignment across states."
      : "Check the appearance and proportions.",
  ];
  return [{ image, caption: captions.filter(Boolean).join("\n") }];
}

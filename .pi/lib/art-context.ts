import { decodePng, encodePng, type PngImage } from "./art-png.ts";
import { blitNearest, newImage, resizeNearest } from "./static-art.ts";
import { bitmapLabel } from "../../tools/asset-image.ts";
import type { ItemScenes } from "./item-scenes.ts";

export type ArtView = { caption: string; image: Buffer };

const previewEdge = 1600;
export const imageEdge = 2000;

// One native frame, optionally paired with the same frame from the original.
export function frameRow(parts: PngImage[], maxWidth = previewEdge, maxHeight = previewEdge, maxZoom = Infinity) {
  const { width, height } = parts[0];
  const gap = parts.length > 1 ? 12 : 0;
  const scale = Math.min(maxZoom, previewScale(width, height, (maxWidth - gap) / parts.length, maxHeight));
  const w = Math.max(1, Math.floor(width * scale)), h = Math.max(1, Math.floor(height * scale));
  const canvas = newImage(parts.length * w + gap, h);
  parts.forEach((frame, i) => {
    const src = scale < 1 ? resizeNearest(frame, w, h) : frame;
    blitNearest(canvas, src, i * (w + gap), 0, Math.max(1, scale));
  });
  return { canvas, scale };
}

export function coordinateGrid(image: PngImage, block: number) {
  const { width, height } = image;
  const columns = width / block, rows = height / block;
  const left = Math.max(28, String(rows - 1).length * 8 + 10), top = 25;
  const scale = previewScale(width, height, imageEdge - left - 7, imageEdge - top - 7, 24 / block);
  const w = Math.max(1, Math.floor(width * scale)), h = Math.max(1, Math.floor(height * scale));
  const canvas = newImage(left + w + 7, top + h + 7);
  canvas.rgba.fill(Buffer.from([23, 35, 48, 255]));
  const pixels = resizeNearest(image, w, h).rgba;
  // Thin out the guides on large images so they do not cover the artwork.
  const step = Math.max(1, Math.ceil(5 / (scale * block)));
  const spacing = step * block * scale;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      let color = pixels[i + 3] ? pixels.readUInt32BE(i) : 0x2a4255ff;
      if (x % spacing < 1 || y % spacing < 1) color = 0x516478ff;
      canvas.rgba.writeUInt32BE(color, 4 * ((top + y) * canvas.width + left + x));
    }
  }
  const label = bitmapLabel(canvas.rgba, canvas.width);
  const stride = step * Math.ceil(Math.max(24, String(columns - 1).length * 8 + 2) / spacing);
  for (let x = 0; x < columns; x += stride) {
    const center = left + (x + 0.5) * block * scale;
    label(Math.floor(center - String(x).length * 4) + 1, 8, String(x));
  }
  for (let y = 0; y < rows; y += stride)
    label(left - 6 - String(y).length * 8, top + Math.floor((y + 0.5) * block * scale - 5), String(y));
  return { canvas, scale, logicalGrid: { columns, rows, block } };
}

// Scale the complete layout, never the individual sprites in it.
export function previewScale(
  width: number,
  height: number,
  maxWidth = previewEdge,
  maxHeight = maxWidth,
  minZoom = 1,
) {
  const fit = Math.min(maxWidth / width, maxHeight / height);
  return fit < 1
    ? fit
    : Math.min(Math.floor(fit), Math.max(minZoom, Math.ceil(256 / Math.min(width, height))));
}

// Both complete PNGs use the same scale. Reduce large inputs before allocating the strip.
export function imagePair(left: PngImage, right: PngImage, autoLayout = false) {
  const gap = 8;
  const limit = autoLayout ? imageEdge : previewEdge;
  const across = previewScale(
    left.width + right.width,
    Math.max(left.height, right.height),
    limit - gap,
    limit,
  );
  const down = autoLayout
    ? previewScale(Math.max(left.width, right.width), left.height + right.height, limit, limit - gap)
    : 0;
  const stacked = down > across;
  const scale = Math.max(across, down);
  const fit = (image: PngImage) =>
    scale < 1
      ? resizeNearest(
          image,
          Math.max(1, Math.floor(image.width * scale)),
          Math.max(1, Math.floor(image.height * scale)),
        )
      : image;
  const a = fit(left),
    b = fit(right);
  const zoom = Math.max(1, scale);
  const previewWidth = stacked ? Math.max(a.width, b.width) * zoom : (a.width + b.width) * zoom + gap;
  const previewHeight = stacked ? (a.height + b.height) * zoom + gap : Math.max(a.height, b.height) * zoom;
  const strip = newImage(previewWidth, previewHeight);
  let offset = 0;
  for (const part of [a, b]) {
    const x = stacked ? Math.floor((previewWidth - part.width * zoom) / 2) : offset;
    const y = stacked ? offset : Math.floor((previewHeight - part.height * zoom) / 2);
    blitNearest(strip, part, x, y, zoom);
    offset += (stacked ? part.height : part.width) * zoom + gap;
  }
  return { scale, stacked, previewWidth, previewHeight, imagePreview: encodePng(strip) };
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
  base?: string,
): ArtView[] {
  const { shapes, surface, dirt } = views;
  const { image, zoom } = strip([shapes, surface, dirt]);
  const caption = {
    block:
      "Left to right: block connections, continuous surface, contact with dirt.\nCheck for gaps at corners and seams between tiles.",
    grass: base
      ? `Left to right: surface edges, flat ground, a hill.\nBase material: ${base}.`
      : "Left to right: grass edges, flat ground, a hill.\nCheck that the grass follows the surface around corners.",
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

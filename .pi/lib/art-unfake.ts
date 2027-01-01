import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { executable } from "../../tools/art-portrait/native.ts";
import { decodePng, encodePng, type PngImage } from "./art-png.ts";

const run = promisify(execFile);

async function withUnfake<T>(
  signal: AbortSignal | undefined,
  fn: (work: string, exec: (args: string[]) => Promise<unknown>) => Promise<T>,
): Promise<T> {
  signal?.throwIfAborted();
  const binary = executable();
  const work = await mkdtemp(join(tmpdir(), "terraria-unfake-"));
  try {
    return await fn(work, (args) =>
      run(binary, args, { signal, windowsHide: true }),
    );
  } finally {
    await rm(work, { force: true, recursive: true, maxRetries: 3 });
  }
}

export async function unfakeVisiblePalette(
  image: PngImage,
  signal?: AbortSignal,
): Promise<string[]> {
  const pixels = Buffer.alloc(image.rgba.length);
  let length = 0;
  for (let offset = 0; offset < image.rgba.length; offset += 4) {
    if (image.rgba[offset + 3] === 0) continue;
    image.rgba.copy(pixels, length, offset, offset + 4);
    length += 4;
  }
  if (length === 0) return [];

  return withUnfake(signal, async (work, exec) => {
    const input = join(work, "visible.png");
    const manifest = join(work, "quantize.json");
    await writeFile(
      input,
      encodePng({
        width: length / 4,
        height: 1,
        rgba: pixels.subarray(0, length),
      }),
      { signal },
    );
    await exec([
      "quantize",
      input,
      "-c",
      "16",
      "-o",
      join(work, "reduced.png"),
      "--manifest",
      manifest,
    ]);
    const data = JSON.parse(
      await readFile(manifest, { encoding: "utf8", signal }),
    ) as { quantize?: { palette?: unknown } };
    const palette = data.quantize?.palette;
    if (
      !Array.isArray(palette) ||
      palette.length < 1 ||
      palette.length > 16 ||
      !palette.every(
        (color) => typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color),
      )
    ) {
      throw new Error("INVALID_UNFAKE_PALETTE");
    }
    return palette;
  });
}

export async function unfakePixels(
  image: PngImage,
  scale: number,
  palette?: readonly string[] | number,
  signal?: AbortSignal,
  reserveColor?: string,
  method: "dominant" | "nearest" = "dominant",
): Promise<PngImage> {
  signal?.throwIfAborted();
  if (scale === 1 && !palette) return image;
  return withUnfake(signal, async (work, exec) => {
    const input = join(work, "input.png");
    const paletteFile = join(work, "palette.txt");
    await writeFile(input, encodePng(image), { signal });
    const quantize = async (source: string, name: string) => {
      const output = join(work, name);
      const reserve = reserveColor ? ["--reserve-color", reserveColor] : [];
      await exec([
        "quantize",
        source,
        ...(typeof palette === "number"
          ? ["-c", String(palette)]
          : ["--palette", paletteFile]),
        ...reserve,
        "-o",
        output,
      ]);
      return output;
    };
    let result = input;
    if (palette) {
      if (typeof palette !== "number")
        await writeFile(paletteFile, palette.join("\n") + "\n", { signal });
      // Video frames and exact color edits retain the nearest-sampling path.
      if (method === "nearest" && scale !== 1)
        result = await quantize(result, "mapped.png");
    }
    if (scale !== 1) {
      const reduced = join(work, "reduced.png");
      await exec([
        "downscale",
        result,
        "-s",
        String(scale),
        "-m",
        method,
        "--no-align",
        "--no-elastic",
        "-o",
        reduced,
      ]);
      result = reduced;
    }
    if (palette) result = await quantize(result, "final.png");
    return decodePng(await readFile(result, { signal }));
  });
}

export const CHARACTER_COLORS = 48;

// Count the shorter opaque span through an edge pixel, in logical blocks.
// Darkening rises exponentially from 16% at one block to 80% at eight.
function edgeShade(image: PngImage, x: number, y: number, block: number) {
  const { width, height, rgba } = image;
  const maxThickness = 8;
  function span(dx: number, dy: number) {
    let length = 1;
    for (const sign of [-1, 1]) {
      for (let n = 1; length < maxThickness; n++) {
        const px = x + sign * n * dx;
        const py = y + sign * n * dy;
        if (
          px < 0 ||
          py < 0 ||
          px >= width ||
          py >= height ||
          !rgba[4 * (py * width + px) + 3]
        )
          break;
        length++;
      }
    }
    return length;
  }
  const thickness = Math.min(span(block, 0), span(0, block));
  return 1 - 0.16 * 5 ** ((thickness - 1) / (maxThickness - 1));
}

function shadeEdge(
  frame: PngImage,
  x: number,
  y: number,
  block: number,
  outline: "uniform" | "adaptive",
  color: Buffer,
  offset: number,
) {
  const shade = outline === "adaptive" ? edgeShade(frame, x, y, block) : 0.52;
  for (let c = offset; c < offset + 3; c++)
    color[c] = Math.round(color[c] * shade);
}

// Sample one logical pixel away. Process each physical pixel separately so
// partial blocks and translucent edges retain their original alpha.
export function outlinePng(
  bytes: Buffer,
  outline: "adaptive" | "uniform" = "adaptive",
) {
  return encodePng(outlineFrame(decodePng(bytes), outline));
}

export function outlineFrame(
  image: PngImage,
  outline: "uniform" | "adaptive" = "adaptive",
) {
  const { width, height, rgba } = image;
  const block = 2,
    step = block * 4,
    row = width * step;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = (y * width + x) * 4 + 3;
      if (!rgba[alpha]) continue;
      if (
        x < block ||
        x + block >= width ||
        y < block ||
        y + block >= height ||
        !rgba[alpha - step] ||
        !rgba[alpha + step] ||
        !rgba[alpha - row] ||
        !rgba[alpha + row]
      ) {
        shadeEdge(image, x, y, block, outline, rgba, alpha - 3);
      }
    }
  }
  return image;
}

// Outline each frame independently, then quantize all frames together.
export async function styleFrames(
  frames: PngImage[],
  block: number,
  signal?: AbortSignal,
  palette: number | readonly string[] = 24,
  outline: "uniform" | "adaptive" = "uniform",
) {
  const step = 4 * block;
  const samples: Buffer[] = [];
  const offsets: number[][] = [];
  for (const frame of frames) {
    const { width, height, rgba } = frame;
    const row = width * step;
    const visible: number[] = [];
    offsets.push(visible);
    for (let y = 0; y + block <= height; y += block) {
      for (let x = 0; x + block <= width; x += block) {
        const i = 4 * (y * width + x);
        const alpha = i + 3;
        if (!rgba[alpha]) continue;
        const color = Buffer.from(rgba.subarray(i, i + 4));
        const edge =
          x === 0 ||
          x + 2 * block > width ||
          y === 0 ||
          y + 2 * block > height ||
          !rgba[alpha - step] ||
          !rgba[alpha + step] ||
          !rgba[alpha - row] ||
          !rgba[alpha + row];
        if (edge) shadeEdge(frame, x, y, block, outline, color, 0);
        visible.push(i);
        samples.push(color);
      }
    }
  }
  if (!samples.length) return;
  const visible = {
    width: samples.length,
    height: 1,
    rgba: Buffer.concat(samples),
  };
  const reduced = await unfakePixels(visible, 1, palette, signal);
  let index = 0;
  for (const [frame, { width, rgba }] of frames.entries()) {
    for (const offset of offsets[frame]) {
      const color = reduced.rgba.subarray(index, index + 4);
      index += 4;
      for (let y = 0; y < block; y++) {
        const start = offset + y * width * 4;
        rgba.fill(color, start, start + step);
      }
    }
  }
}

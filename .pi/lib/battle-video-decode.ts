import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { encodePng, type PngImage } from "./art-png.ts";
import { newImage, blitNearest } from "./static-art.ts";
import { bitmapLabel } from "../../tools/asset-image.ts";
export const VIDEO_CANVAS = [1024, 1024] as const;

const run = promisify(execFile);
export const VIDEO_FRAME_COUNT = 8;
export const VIDEO_SOURCE_SECONDS = 4;
const sourceWidth = 640,
  sourceHeight = 640;

export type VideoDecoder = Readonly<{ ffmpeg: string; ffprobe: string }>;
export type VideoSource = {
  width: number;
  height: number;
  fps: number;
  duration: number;
  frameCount: number;
};

async function available(
  binary: string,
  program: keyof VideoDecoder,
  signal?: AbortSignal,
): Promise<boolean> {
  try {
    const { stdout } = await run(binary, ["-version"], {
      signal,
      windowsHide: true,
      timeout: 5000,
      maxBuffer: 64 * 1024,
    });
    return stdout.startsWith(`${program} version `);
  } catch {
    signal?.throwIfAborted();
    return false;
  }
}

async function verifiedBundledDecoder(
  names: VideoDecoder,
  signal?: AbortSignal,
): Promise<VideoDecoder | undefined> {
  const platform =
    process.platform === "darwin" && process.arch === "arm64"
      ? "macos-arm64"
      : process.platform === "win32" && process.arch === "x64"
        ? "windows-x64"
        : undefined;
  if (!platform) return undefined;

  const directory = join(import.meta.dirname, "../../vendor/ffmpeg", platform);
  try {
    const manifest = await readFile(join(directory, "checksums.json"), {
      encoding: "utf8",
      signal,
    });
    const hashes = JSON.parse(manifest) as Record<string, unknown> | null;
    const verified = await Promise.all(
      Object.values(names).map(async (name) => {
        const expected = hashes?.[name];
        if (typeof expected !== "string" || !/^[a-f0-9]{64}$/.test(expected))
          return false;
        const bytes = await readFile(join(directory, name), { signal });
        return createHash("sha256").update(bytes).digest("hex") === expected;
      }),
    );
    if (verified.every(Boolean))
      return {
        ffmpeg: join(directory, names.ffmpeg),
        ffprobe: join(directory, names.ffprobe),
      };
  } catch {
    signal?.throwIfAborted();
  }
  return undefined;
}

export async function findVideoDecoder(
  signal?: AbortSignal,
): Promise<VideoDecoder> {
  signal?.throwIfAborted();
  const ffmpeg = process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";
  const ffprobe = process.platform === "win32" ? "ffprobe.exe" : "ffprobe";
  const names = { ffmpeg, ffprobe };
  const bundled = await verifiedBundledDecoder(names, signal);
  const candidates = bundled ? [bundled, names] : [names];
  if (process.platform === "darwin") {
    for (const bin of ["/opt/homebrew/bin", "/usr/local/bin"]) {
      candidates.push({
        ffmpeg: join(bin, ffmpeg),
        ffprobe: join(bin, ffprobe),
      });
    }
  }
  for (const candidate of candidates) {
    signal?.throwIfAborted();
    const checks = await Promise.all([
      available(candidate.ffmpeg, "ffmpeg", signal),
      available(candidate.ffprobe, "ffprobe", signal),
    ]);
    if (checks.every(Boolean)) return candidate;
  }
  throw new Error("VIDEO_DECODER_REQUIRED");
}

type ProbeStream = {
  codec_type?: string;
  width?: number;
  height?: number;
  avg_frame_rate?: string;
  duration?: string;
  nb_read_frames?: string;
  sample_aspect_ratio?: string;
};

// Generating or recovering an MP4 does not require the local decoder.
export async function downloadedVideoInfo(path: string, signal?: AbortSignal) {
  try {
    const decoder = await findVideoDecoder(signal);
    const video = await inspectVideo(decoder, path, signal);
    return { decoder, video };
  } catch {
    return undefined;
  }
}

async function inspectVideo(
  decoder: VideoDecoder,
  path: string,
  signal?: AbortSignal,
  mode: "native" | "legacy" = "native",
): Promise<VideoSource> {
  const legacy = mode === "legacy";
  let streams: ProbeStream[];
  try {
    const { stdout } = await run(
      decoder.ffprobe,
      [
        "-v",
        "error",
        "-protocol_whitelist",
        "file,pipe",
        "-f",
        "mov",
        "-threads",
        "1",
        "-count_frames",
        "-show_entries",
        "stream=codec_type,width,height,avg_frame_rate,nb_read_frames,duration,sample_aspect_ratio",
        "-of",
        "json",
        "-i",
        path,
      ],
      { signal, windowsHide: true, timeout: 90_000, maxBuffer: 64 * 1024 },
    );
    streams = (JSON.parse(stdout) as { streams: ProbeStream[] }).streams;
    if (!Array.isArray(streams)) throw new Error();
  } catch {
    signal?.throwIfAborted();
    throw new Error("VIDEO_PROBE_FAILED");
  }
  if (legacy && streams.some((stream) => stream.codec_type === "audio"))
    throw new Error("VIDEO_SOURCE_HAS_AUDIO");
  const tracks = streams.filter((stream) => stream.codec_type === "video");
  if (tracks.length !== 1) throw new Error("VIDEO_SOURCE_TRACKS");
  const {
    width = 0,
    height = 0,
    sample_aspect_ratio,
    avg_frame_rate,
    duration,
    nb_read_frames,
  } = tracks[0];
  if (
    legacy &&
    (width !== sourceWidth ||
      height !== sourceHeight ||
      (sample_aspect_ratio &&
        !["1:1", "N/A", "0:1"].includes(sample_aspect_ratio)))
  ) {
    throw new Error("VIDEO_SOURCE_GEOMETRY");
  }
  const [rate, denominator] = (avg_frame_rate ?? "").split("/").map(Number);
  const fps = rate / denominator;
  const frameCount = Number(nb_read_frames);
  const seconds = Number(duration);
  if (
    !Number.isFinite(fps) ||
    fps <= 0 ||
    !Number.isSafeInteger(frameCount) ||
    !width ||
    !height ||
    frameCount <= (legacy ? VIDEO_FRAME_COUNT : 0) ||
    !Number.isFinite(seconds)
  )
    throw new Error("VIDEO_SOURCE_FRAMES");
  // Ark may include one extra source frame for the closing still.
  if (
    legacy &&
    (Math.abs(fps - 24) > 0.1 ||
      ![4, 5].some((n) => Math.abs(seconds - n) <= 0.1))
  )
    throw new Error("VIDEO_SOURCE_DURATION");
  return { width, height, fps, duration: seconds, frameCount };
}

export async function decodeBattleVideo(
  decoder: VideoDecoder,
  path: string,
  signal?: AbortSignal,
  selection?: number[] | number,
  mode: "native" | "legacy" | "animation" = "legacy",
) {
  const video = await inspectVideo(
    decoder,
    path,
    signal,
    mode === "legacy" ? "legacy" : "native",
  );
  const { width, height } = video;
  const tailFrame = video.frameCount - 1;
  const count =
    typeof selection === "number"
      ? selection
      : Math.min(VIDEO_FRAME_COUNT, video.frameCount);
  const sampledFrames = Array.isArray(selection)
    ? selection
    : Array.from({ length: count }, (_, i) =>
        count >= video.frameCount
          ? Math.floor((i * video.frameCount) / count)
          : Math.round((i * tailFrame) / count),
      );
  if (
    !sampledFrames.length ||
    (mode !== "animation" && sampledFrames.length > 32) ||
    sampledFrames.some(
      (n, i) =>
        !Number.isSafeInteger(n) ||
        n < 0 ||
        n >= (mode === "legacy" ? tailFrame : video.frameCount) ||
        (mode !== "animation" && i > 0 && n <= sampledFrames[i - 1]),
    )
  )
    throw new Error("INVALID_FRAMES");
  const indices = [...new Set([0, ...sampledFrames, tailFrame])].sort(
    (a, b) => a - b,
  );
  const expression = indices.map((i) => "eq(n," + i + ")").join("+");
  const decoded = await readFrames(
    decoder,
    path,
    width,
    height,
    indices.length,
    "select='" + expression + "'",
    signal,
  );
  const lookup = new Map(indices.map((n, i) => [n, decoded[i]]));
  return {
    frames: sampledFrames.map((index) => lookup.get(index)!),
    first: decoded[0],
    tail: decoded.at(-1)!,
    sampledFrames,
    tailFrame,
    video,
  };
}

async function readFrames(
  decoder: VideoDecoder,
  path: string,
  width: number,
  height: number,
  count: number,
  filter: string,
  signal?: AbortSignal,
) {
  const frameBytes = width * height * 4;
  let rgba: Buffer;
  try {
    const { stdout } = await run(
      decoder.ffmpeg,
      [
        "-v",
        "error",
        "-nostdin",
        "-protocol_whitelist",
        "file,pipe",
        "-f",
        "mov",
        "-threads",
        "1",
        "-noautorotate",
        "-i",
        path,
        "-map",
        "0:v:0",
        "-an",
        "-vf",
        filter,
        "-fps_mode",
        "passthrough",
        "-threads",
        "1",
        "-pix_fmt",
        "rgba",
        "-f",
        "rawvideo",
        "pipe:1",
      ],
      {
        signal,
        encoding: "buffer",
        windowsHide: true,
        timeout: 120_000,
        maxBuffer: count * frameBytes,
      },
    );
    rgba = stdout;
  } catch {
    signal?.throwIfAborted();
    throw new Error("VIDEO_DECODE_FAILED");
  }
  if (rgba.length !== frameBytes * count)
    throw new Error("VIDEO_DECODE_FRAMES");
  return Array.from({ length: count }, (_, index): PngImage => ({
    width,
    height,
    rgba: rgba.subarray(index * frameBytes, (index + 1) * frameBytes),
  }));
}

export function frameSheetIndices(count: number) {
  const samples = Math.min(24, count);
  return Array.from({ length: samples }, (_, i) =>
    samples === 1 ? 0 : Math.round((i * (count - 1)) / (samples - 1)),
  );
}

// Measure all frames at low resolution, including poses between the samples.
export function frameSheetCrop(
  frames: PngImage[],
  width: number,
  height: number,
) {
  const full = [0, 0, width, height];
  const { width: w, height: h, rgba: bg } = frames[0];
  let left = w,
    top = h,
    right = -1,
    bottom = -1;
  for (const { rgba } of frames) {
    const distance = (i: number) =>
      Math.abs(rgba[i] - bg[0]) +
      Math.abs(rgba[i + 1] - bg[1]) +
      Math.abs(rgba[i + 2] - bg[2]);
    // If the corners disagree, keep the original canvas.
    if (
      [0, w - 1, w * (h - 1), w * h - 1].some(
        (pixel) => distance(pixel * 4) > 60,
      )
    )
      return full;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (distance((y * w + x) * 4) <= 175) continue;
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
  }
  if (right < 0) return full;
  // Pad by three thumbnail pixels and round outwards for chroma subsampling.
  const x = 2 * Math.floor((Math.max(0, left - 3) * width) / w / 2);
  const y = 2 * Math.floor((Math.max(0, top - 3) * height) / h / 2);
  const endX = Math.min(width, 2 * Math.ceil(((right + 4) * width) / w / 2));
  const endY = Math.min(height, 2 * Math.ceil(((bottom + 4) * height) / h / 2));
  return [x, y, endX - x, endY - y];
}

export async function numberedFrameSheet(
  decoder: VideoDecoder,
  path: string,
  video: VideoSource,
  signal?: AbortSignal,
) {
  const indices = frameSheetIndices(video.frameCount);
  const cols = Math.min(6, indices.length);
  const page = newImage(cols * 200, Math.ceil(indices.length / cols) * 220);
  page.rgba.fill(Buffer.from([27, 37, 52, 255]));
  const label = bitmapLabel(page.rgba, page.width);
  const probe = 96 / Math.max(video.width, video.height);
  const pw = Math.max(1, Math.round(video.width * probe));
  const ph = Math.max(1, Math.round(video.height * probe));
  const frames = await readFrames(
    decoder,
    path,
    pw,
    ph,
    video.frameCount,
    `scale=${pw}:${ph}`,
    signal,
  );
  const [left, top, width, height] = frameSheetCrop(
    frames,
    video.width,
    video.height,
  );
  const scale = 192 / Math.max(width, height);
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const select = indices.map((i) => `eq(n,${i})`).join("+");
  const cells = await readFrames(
    decoder,
    path,
    w,
    h,
    indices.length,
    `select='${select}',crop=${width}:${height}:${left}:${top}:exact=1,scale=${w}:${h}`,
    signal,
  );
  cells.forEach((cell, i) => {
    const x = (i % cols) * 200,
      y = Math.floor(i / cols) * 220;
    blitNearest(
      page,
      cell,
      x + Math.floor((200 - w) / 2),
      y + Math.floor((200 - h) / 2),
      1,
    );
    const text = "#" + indices[i];
    label(x + 101 - 4 * text.length, y + 202, text);
  });
  return encodePng(page);
}

export async function encodeBattleVideoGif(
  decoder: VideoDecoder,
  apng: string,
  loop: boolean,
  finalDelayCentiseconds: number,
  signal?: AbortSignal,
): Promise<Buffer> {
  try {
    const { stdout } = await run(
      decoder.ffmpeg,
      [
        "-v",
        "error",
        "-nostdin",
        "-ignore_loop",
        "1",
        "-i",
        apng,
        "-filter_complex",
        "split[frames][colors];[colors]palettegen[palette];[frames][palette]paletteuse=dither=none",
        "-fps_mode",
        "passthrough",
        "-loop",
        loop ? "0" : "-1",
        "-final_delay",
        String(finalDelayCentiseconds),
        "-f",
        "gif",
        "pipe:1",
      ],
      {
        signal,
        encoding: "buffer",
        windowsHide: true,
        timeout: 30_000,
        maxBuffer: 1024 * 1024,
      },
    );
    return stdout;
  } catch {
    signal?.throwIfAborted();
    throw new Error("VIDEO_PREVIEW_FAILED");
  }
}

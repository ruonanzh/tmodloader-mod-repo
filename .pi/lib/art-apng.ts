import { resolve } from "node:path";
import { frameRow } from "./art-context.ts";
import { encodeApng, type PngImage } from "./art-png.ts";
import { publishArtOutput } from "./art-tool-files.ts";

// Scale only the standalone preview, one frame at a time.
export function previewApng(frames: readonly PngImage[], delay: readonly [number, number]) {
  return encodeApng(frames.map(frame => ({
    get image() { return frameRow([frame]).canvas; },
    delay,
  })), true);
}

// Same timing as the Terraria comparison card. APNG delays use two uint16s.
export function loopApng(frames: readonly PngImage[], duration: number) {
  const seconds = duration / frames.length;
  const hz = Math.round(1 / seconds);
  const denominator = Math.abs(seconds * hz - 1) < 1e-10 && hz <= 65535
    ? hz : Math.max(1, Math.min(60000, Math.floor(65535 / seconds)));
  const delay = [Math.max(1, Math.min(65535, Math.round(seconds * denominator))), denominator] as const;
  return previewApng(frames, delay);
}

export function withAnimationPreview<T extends { card?: string; notes?: string[] }>(
  root: string,
  result: T,
  render: () => Buffer,
): T & { animationPreview?: string; notes?: string[] } {
  if (!result.card) return result;
  const path = resolve(root, result.card.replace(/\.modpage\.html$/, ".preview.apng"));
  try {
    return { ...result, animationPreview: publishArtOutput(root, path, render()) };
  } catch {
    // The finished artwork is already available. Keep paid jobs successful.
    const note = "NOTE: Could not save the APNG preview. The Art Card is available.";
    return { ...result, notes: [...(result.notes ?? []), note] };
  }
}

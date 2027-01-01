import { animationPreview } from "./art-context.ts";
import { withAnimationPreview } from "./art-apng.ts";
import { basename, dirname, extname, join } from "node:path";
import { styleFrames } from "./art-unfake.ts";
import { animationCard } from "./art-sheet.ts";
import { decodePng, encodePng, type PngImage } from "./art-png.ts";
import {
  artOutput,
  getPalette,
  modFile,
  publishArtwork,
  publishArtOutput,
  readArtReference,
  readRequired,
} from "./art-tool-files.ts";
import { prepareAnimation } from "./item-animation.ts";
import { readGenerationReceipt } from "./paid-art-job.ts";
import {
  cropPixels,
  gridNotes,
  processStatic,
  recolorStatic,
  staticTarget,
  subjectBounds,
  removeChromaKey,
} from "./static-art.ts";
import type { ArtParams } from "./static-art-tool.ts";

async function deliver(
  root: string,
  mod: string,
  p: ArtParams,
  prepared: ReturnType<typeof prepareAnimation>,
  png: Buffer,
  signal?: AbortSignal,
) {
  const {
    animation,
    result: { issues },
  } = prepared;
  const file = p.out ?? p.source ?? "animation.png";
  const name = basename(file, extname(file));
  const { html, renderPreview } = await animationCard(
    root,
    mod,
    { ...p, name },
    prepared,
    png,
    signal,
  );
  signal?.throwIfAborted();
  const files =
    p.action === "preview"
      ? {
          path: p.source,
          card: publishArtOutput(
            root,
            join(mod, ".preview", name + ".modpage.html"),
            Buffer.from(html),
          ),
        }
      : publishArtwork(root, mod, artOutput(root, mod, p), png, html);
  const result = {
    ok: true,
    ...files,
    artPreview: animationPreview(prepared.result.frames),
    animation,
    issues,
    review: issues.length > 0,
    notes: p.action === "preview" ? gridNotes(file, png) : undefined,
  };
  return withAnimationPreview(root, result, renderPreview);
}

export async function generateAnimatedItem(
  root: string,
  mod: string,
  p: ArtParams,
  raw: Buffer,
  size: readonly number[],
  block: number,
  palette?: string[],
  signal?: AbortSignal,
) {
  const page = decodePng(raw);
  const w = Math.floor(page.width / 2),
    h = Math.floor(page.height / 2);
  if (p.chromaKey) removeChromaKey(page, p.chromaKey, palette);
  const cells = [0, 1, 2, 3].map((i) =>
    cropPixels(page, [(i % 2) * w, Math.floor(i / 2) * h, w, h]),
  );
  const bounds = subjectBounds(cells);
  const target = staticTarget(size);
  const frames: PngImage[] = [];
  for (const cell of cells) {
    const { png } = await processStatic(
      target,
      encodePng(cell),
      { fitSubject: bounds, block, palette },
      signal,
    );
    frames.push(decodePng(png));
  }
  if (!palette) await styleFrames(frames, block, signal);
  const params = {
    ...p,
    type: "item_sheet",
    action: "assemble",
    source: undefined,
    sources: frames.map((_, i) => String(i)),
    duration: p.duration ?? 0.4,
    block,
  };
  const prepared = prepareAnimation(
    root,
    mod,
    params,
    frames[0],
    undefined,
    (key) => frames[Number(key)],
  );
  return deliver(
    root,
    mod,
    params,
    prepared,
    encodePng(prepared.result.image),
    signal,
  );
}

export async function finishAnimatedItem(
  root: string,
  mod: string,
  p: ArtParams,
  signal?: AbortSignal,
) {
  const path = modFile(root, mod, p.source!, ".png");
  const saved = readGenerationReceipt(root, dirname(path)) as
    | {
        geometry?: { size: number[] };
        grid?: { block: number };
        palette?: string[];
        duration?: number;
      }
    | undefined;
  const size = p.size ?? saved?.geometry?.size ?? [32, 32];
  const palette = getPalette(root, mod, p.palette ?? saved?.palette);
  return generateAnimatedItem(
    root,
    mod,
    { ...p, duration: p.duration ?? saved?.duration },
    readRequired(root, path),
    size,
    p.block ?? saved?.grid?.block ?? 2,
    palette,
    signal,
  );
}

export async function processAnimatedItem(
  root: string,
  mod: string,
  p: ArtParams,
  signal?: AbortSignal,
) {
  if (p.action !== "preview" && p.action !== "recolor")
    throw Error("INVALID_ACTION");
  if (p.action === "preview" && p.out) throw Error("INVALID_ACTION");
  if (p.action === "recolor" && !p.out) throw Error("INVALID_PATH");
  const source =
    p.action === "preview"
      ? readRequired(root, modFile(root, mod, p.reference, ".png"))
      : readArtReference(root, mod, p.reference);
  const png =
    p.action === "preview"
      ? source
      : recolorStatic(
          source,
          {
            mode: p.mode,
            map: p.map,
            targetColor: p.targetColor,
            gradient: p.gradient,
            mask: p.mask
              ? readRequired(root, modFile(root, mod, p.mask, ".png"))
              : undefined,
          },
          signal,
        );
  const image = decodePng(png);
  const prepared = prepareAnimation(
    root,
    mod,
    { ...p, action: "check" },
    decodePng(source),
    image,
    () => image,
  );
  return deliver(root, mod, p, prepared, png, signal);
}

import { basename, extname, join, resolve } from "node:path";
import { runAssetWorker } from "./asset-worker.ts";
import { gridNotes } from "./static-art.ts";
import {
  portablePath,
  publishArtOutput,
  readArtReference,
} from "./art-tool-files.ts";
import { renderArtCard } from "../../tools/art-card/render.ts";

const slots = ["head", "body", "legs", "back", "wings"] as const;
export type WornTextures = Partial<Record<(typeof slots)[number], string>>;

export async function previewWearable(
  root: string,
  mod: string,
  source: WornTextures,
  signal?: AbortSignal,
) {
  const images: Record<string, Buffer> = {};
  const wearable = [];
  for (const slot of slots) {
    const file = source[slot];
    if (file === undefined) continue;
    images[slot] = readArtReference(root, mod, file);
    wearable.push({
      slot: slot[0].toUpperCase() + slot.slice(1),
      path: portablePath(root, resolve(root, file)),
    });
  }
  if (!wearable.length) throw Error("INVALID_PREVIEW");
  const result = await runAssetWorker<{
    error?: string;
    bare: Uint8Array;
    frames: [Uint8Array, Uint8Array][];
    strip: Uint8Array;
  }>({ cwd: root, images }, signal, "tools/player/try-on.mjs");
  if (result.error) throw Error(result.error);
  signal?.throwIfAborted();
  const path = wearable[0].path;
  const name = basename(path, extname(path));
  const html = renderArtCard(
    name,
    undefined,
    Buffer.from(result.bare),
    4,
    undefined,
    undefined,
    {
      worn: wearable.map(({ slot, path }) => ({
        slot,
        name: basename(path),
        png: images[slot.toLowerCase()],
      })),
      poses: result.frames.map((pair) =>
        pair.map((bytes) => Buffer.from(bytes)),
      ),
    },
  );
  const card = publishArtOutput(
    root,
    join(mod, ".preview", name + ".modpage.html"),
    Buffer.from(html),
  );
  return {
    ok: true,
    path,
    card,
    wearable,
    notes: wearable.flatMap(({ slot, path }) =>
      gridNotes(path, images[slot.toLowerCase()]),
    ),
    frameSheetPng: Buffer.from(result.strip),
  };
}

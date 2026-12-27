import { basename, dirname, extname, join, resolve } from "node:path";
import { assetCacheDir, runAssetWorker } from "./asset-worker.ts";
import { readPngSize } from "./art-png.ts";
import { gridNotes } from "./static-art.ts";
import {
  portablePath,
  publishArtOutput,
  readArtReference,
} from "./art-tool-files.ts";
import { renderArtCard } from "../../tools/art-card/render.ts";

const slots = ["head", "body", "legs", "back", "wings"] as const;
export type WornTextures = Partial<Record<(typeof slots)[number], string>>;

function describeImages(
  root: string,
  wearable: { slot: string; path: string }[],
  images: Record<string, Buffer>,
) {
  const parts = wearable.map(({ slot, path }) => {
    const wings = slot === "Wings";
    const size = wings ? readPngSize(images.wings) : { width: 40, height: 56 };
    return {
      slot,
      name: basename(path),
      reference: dirname(resolve(root, path)) === assetCacheDir(root),
      size:
        size.width +
        " × " +
        (wings ? Math.floor(size.height / 4) : size.height) +
        " pixels.",
    };
  });
  const reference = parts.every((p) => p.reference);
  const mixed = !reference && parts.some((p) => p.reference);
  const lines = [
    "Offline equipment preview.",
    "Both images are enlarged 4× for inspection.",
    "",
  ];
  const first = parts[0];
  if (parts.length === 1) {
    lines.push(
      "Image 1: " +
        (reference ? "Reference artwork" : "Your artwork") +
        ", " +
        first.name +
        ".",
      (images.wings ? "Frame 3 of 4. " : "") +
        "Original frame size: " +
        first.size,
    );
  } else {
    const label = mixed
      ? "Equipment"
      : reference
        ? "Reference equipment"
        : "Your equipment";
    lines.push(
      "Image 1: " + label + " in the standing pose, from left to right.",
    );
    for (const part of parts) {
      const origin = mixed
        ? part.reference
          ? " (reference)"
          : " (your artwork)"
        : "";
      lines.push(
        "- " +
          part.slot +
          ": " +
          part.name +
          origin +
          ", " +
          part.size +
          (part.slot === "Wings" ? " Frame 3 of 4." : ""),
      );
    }
  }
  const target =
    parts.length > 1
      ? "all " +
        ["", "", "two", "three", "four", "five"][parts.length] +
        " pieces"
      : reference
        ? "the reference"
        : images.wings
          ? "your wings"
          : "your artwork";
  lines.push(
    "",
    "Image 2: The character before and after equipping " + target + ".",
    "This is the same standing pose shown in the Art Card.",
    "Left: Unequipped.",
    "Right: Equipped.",
    "",
  );
  if (reference)
    lines.push("Check the equipment size, position and visible shape.");
  else
    lines.push(
      "Check whether the worn appearance matches the player's request.",
      "Adjust the artwork and preview it again if needed.",
    );
  return lines;
}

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
    strip: Uint8Array;
    cells: Record<string, number[]>[];
    equipment: Uint8Array;
    comparison: Uint8Array;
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
      strip: Buffer.from(result.strip),
      cells: result.cells,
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
    tryOn: {
      lines: describeImages(root, wearable, images),
      images: [Buffer.from(result.equipment), Buffer.from(result.comparison)],
    },
  };
}

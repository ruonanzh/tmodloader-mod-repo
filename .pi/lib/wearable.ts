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
const mountSlots = ["back", "backExtra", "front", "frontExtra"] as const;
export type WornTextures = Partial<
  Record<(typeof slots | typeof mountSlots)[number], string>
>;
export type MountOptions = {
  frames?: number;
  heightBoost?: number;
  bodyFrame?: number;
  playerYOffsets?: number | number[];
  xOffset?: number;
  yOffset?: number;
  actions?: object;
};

function describeMount(
  parts: { slot: string; path: string }[],
  action: string,
) {
  return [
    [
      "Offline mount preview.",
      "The mount is shown in the first frame of the " + action + " animation.",
      "Both images are enlarged 4×.",
      "",
      "Image 1: Your mount artwork" +
        (parts.length > 1 ? ", shown in separate layers." : "."),
      ...parts.map(({ slot, path }, i) => {
        const side = parts.length === 2 ? (i ? "Right" : "Left") : slot;
        return side + ": " + basename(path);
      }),
    ].join("\n"),
    [
      "Image 2: The same character before and after mounting.",
      "Left: Unmounted.",
      "Right: Riding your mount.",
      "",
      "Check the rider position, size and layer order.",
      "Adjust the artwork or offsets if needed.",
    ].join("\n"),
  ];
}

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
  mount?: MountOptions,
) {
  const images: Record<string, Buffer> = {};
  const wearable = [];
  const worn: { slot: string; name: string; png: Buffer }[] = [];
  for (const slot of mount ? mountSlots : slots) {
    const file = source[slot];
    if (file === undefined) continue;
    images[slot] = readArtReference(root, mod, file);
    const label = slot[0].toUpperCase() + slot.slice(1);
    worn.push({ slot: label, name: basename(file), png: images[slot] });
    wearable.push({
      slot: label,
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
    sequences?: { label: string; frames: number[] }[];
  }>({ cwd: root, images, mount }, signal, "tools/player/try-on.mjs");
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
      worn,
      strip: Buffer.from(result.strip),
      cells: result.cells,
      sequences: result.sequences,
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
    ...(mount ? { mount: true } : {}),
    notes: wearable.flatMap(({ path }, i) => gridNotes(path, worn[i].png)),
    tryOn: {
      lines: mount ? [] : describeImages(root, wearable, images),
      captions: mount
        ? describeMount(
            wearable,
            Object.keys(mount.actions ?? {})[0] ?? "mount",
          )
        : undefined,
      images: [Buffer.from(result.equipment), Buffer.from(result.comparison)],
    },
  };
}

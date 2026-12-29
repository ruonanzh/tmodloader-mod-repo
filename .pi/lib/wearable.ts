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

const slots = [
  "head",
  "body",
  "legs",
  "back",
  "wings",
  "handsOn",
  "handsOff",
  "front",
  "shoes",
  "waist",
  "shield",
  "neck",
  "face",
  "balloon",
  "beard",
  "hair",
  "hairAlt",
] as const;
const mountSlots = ["back", "backExtra", "front", "frontExtra"] as const;
export type WornTextures = Partial<
  Record<(typeof slots | typeof mountSlots)[number], string>
> & { player?: Record<string, string> };
export type Appearance = {
  hairStyle?: number;
  hairMode?: "full" | "hat" | "hide";
  skinVariant?: number;
  hairColor?: string;
  skinColor?: string;
  shirtColor?: string;
};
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
  zoom: [string, string],
) {
  return [
    [
      "Offline mount preview.",
      "The mount is shown in the first frame of the " + action + " animation.",
      "",
      `Image 1 (${zoom[0]}): Your mount artwork` +
        (parts.length > 1 ? ", shown in separate layers." : "."),
      ...parts.map(({ slot, path }, i) => {
        const side = parts.length === 2 ? (i ? "Right" : "Left") : slot;
        return side + ": " + basename(path);
      }),
    ].join("\n"),
    [
      `Image 2 (${zoom[1]}): The same character before and after mounting.`,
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
  zoom: [string, string],
) {
  const lines = [
    "Offline character preview.",
    "",
    `Image 1 (${zoom[0]}): Individual layers in the standing pose, from left to right.`,
  ];
  for (const { slot, path } of wearable) {
    const key = slot[0].toLowerCase() + slot.slice(1);
    const { width, height } = readPngSize(images[slot] ?? images[key]);
    const wings = slot === "Wings";
    const w = width === 360 && !wings ? 40 : width;
    const h = wings ? Math.floor(height / 4) : 56;
    const reference = dirname(resolve(root, path)) === assetCacheDir(root);
    const origin = reference ? " (Reference artwork)" : " (your artwork)";
    const label = slot === "HairAlt" ? "Under-hat hair" : slot;
    const frame = wings ? "Frame 3 of 4. " : "";
    lines.push(
      `- ${label}: ${basename(path)}${origin}, ${frame}${w} × ${h} pixels.`,
    );
  }
  const comparison = [
    `Image 2 (${zoom[1]}): The same character before (left) and after (right) applying the selected layers.`,
    "Check the size, position and overlap of the visible parts.",
  ];
  return [lines.join("\n"), comparison.join("\n")];
}

export async function previewWearable(
  root: string,
  mod: string,
  source: WornTextures,
  signal?: AbortSignal,
  mount?: MountOptions,
  appearance?: Appearance,
) {
  const images: Record<string, Buffer> = {};
  const wearable = [];
  const worn: { slot: string; name: string; png: Buffer }[] = [];
  const entries = (mount ? mountSlots : slots).map(
    (slot): [string, string | undefined] => [slot, source[slot]],
  );
  if (!mount) {
    for (const [name, file] of Object.entries(source.player ?? {})) {
      if (!/^Player_\d+_\d+$/.test(name)) throw Error("INVALID_PREVIEW");
      entries.push([name, file]);
    }
  }
  for (const [slot, file] of entries) {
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
    character: Uint8Array;
    zoom: [string, string];
    sequences?: { label: string; frames: number[] }[];
  }>(
    { cwd: root, images, mount, appearance },
    signal,
    "tools/player/try-on.mjs",
  );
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
  const character = publishArtOutput(
    root,
    resolve(
      root,
      card.replace(
        /\.modpage\.html$/,
        mount ? ".mounted.png" : ".equipped.png",
      ),
    ),
    Buffer.from(result.character),
  );
  const [parts, comparison] = mount
    ? describeMount(
        wearable,
        Object.keys(mount.actions ?? {})[0] ?? "mount",
        result.zoom,
      )
    : describeImages(root, wearable, images, result.zoom);
  return {
    ok: true,
    path,
    card,
    character,
    wearable,
    ...(mount ? { mount: true } : {}),
    notes: wearable.flatMap(({ path }, i) => gridNotes(path, worn[i].png)),
    artPreview: [
      { caption: parts, image: Buffer.from(result.equipment) },
      { caption: comparison, image: Buffer.from(result.comparison) },
    ],
  };
}

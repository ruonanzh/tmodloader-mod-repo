import { frameSheetIndices } from "./battle-video-decode.ts";
import { animationMargins, previewGrid, itemPreview, zoomLabel, type ArtView } from "./art-context.ts";
import { createHash, randomUUID } from "node:crypto";
import { readdirSync, realpathSync } from "node:fs";
import {
  basename,
  dirname,
  extname,
  isAbsolute,
  join,
  resolve,
  sep,
} from "node:path";
import { renderArtCard } from "../../tools/art-card/render.ts";
import { loopApng, withAnimationPreview } from "./art-apng.ts";
import { previewWearable, type MountOptions, type Appearance, type WornTextures } from "./wearable.ts";
import { decodePng, encodePng, type PngImage } from "./art-png.ts";
import { finishPng, previewImage } from "./art-image.ts";
import { guideScene, loadItemStage } from "./item-stage.ts";
import { cropPixels, gridNotes, subjectBounds } from "./static-art.ts";
import { finishAnimatedItem, processAnimatedItem } from "./animated-item.ts";
import { finishFurniture, previewFurniture, stateLayout } from "./furniture-art.ts";
import { finishBlock, previewBlock } from "./block-art.ts";
import { processVideo } from "./video-animation.ts";
import { finishFirstFrame } from "./first-frame.ts";
import { foodCard } from "./food-art.ts";
import { itemCardScenes } from "./art-item-preview.ts";
import { markdownPath } from "./asset-worker.ts";
import { runArtGeneration } from "./art-generation.ts";
import { runArtSheet } from "./art-sheet.ts";
import { runStaticArtTool, type ArtParams } from "./static-art-tool.ts";
import { toolFailure } from "./mod-artifacts.ts";
import { truncate } from "./tool-output.ts";
import {
  checkedPath,
  findBoundMod,
  jobPath,
  modFile,
  portablePath,
  publishArtOutput,
  readArtReference,
  readRequired,
  readChecked,
  type ArtSettingsSource,
  type ArtToolContext,
} from "./art-tool-files.ts";

type Command = Partial<ArtParams> & { action: string };
type Result = Record<string, unknown>;

function binding(ctx: ArtToolContext) {
  const root = realpathSync.native(ctx.cwd);
  const mod = findBoundMod(ctx, root, {});
  return { root, mod, modDir: portablePath(root, mod) };
}

async function groundPreview(
  ctx: ArtToolContext,
  root: string,
  sheet: PngImage,
  frames = 1,
  frame = 0,
  onGround = true,
  signal?: AbortSignal,
) {
  const width = sheet.width, height = sheet.height / frames;
  if (!Number.isSafeInteger(frames) || frames < 1 || !Number.isInteger(height) ||
      !Number.isSafeInteger(frame) || frame < 0 || frame >= frames)
    throw Error("INVALID_PREVIEW");

  const cell = frames === 1 ? sheet : cropPixels(sheet, [0, frame * height, width, height]);
  const info = [
    `Frame index: ${frame}`,
    `Frame count: ${frames}`,
    `Frame size: ${width} × ${height} px`,
  ];
  const result = { ok: true, width, height, frames, frame, groundInfo: info };
  if (!cell.rgba.some((alpha, i) => i % 4 === 3 && alpha)) {
    info.push("NOTE: The selected frame has no visible pixels.");
    return result;
  }

  // Count partially visible pixels in both the measurements and the comparison.
  const bounds = subjectBounds([cell], 0);
  const [, top, visibleWidth, visibleHeight] = bounds;
  const bottomMargin = height - top - visibleHeight;
  const stage = onGround && await loadItemStage(root, () => findBoundMod(ctx, root, {}), signal, "guide");
  const scene = stage && stage.guide ? guideScene(stage, cropPixels(cell, bounds)) : undefined;
  const { image, zoom } = previewGrid([scene ?? cell]);
  info.push(
    `Visible size: ${visibleWidth} × ${visibleHeight} px`,
    `Bottom transparent margin: ${bottomMargin} px`,
    "",
  );
  if (scene) {
    info.push(
      `Ground comparison at ${zoom} zoom.`,
      "Left: the vanilla Guide NPC.",
      "Right: the selected frame without mirroring.",
      "Both sprites are aligned to the ground for comparison.",
      "This preview does not apply your mod's drawing code.",
    );
  } else {
    if (onGround) info.push("NOTE: The Guide comparison is unavailable.");
    info.push(`Showing the selected frame at ${zoom}.`);
  }
  return { ...result, visibleWidth, visibleHeight, bottomMargin, imagePreview: image };
}

export async function previewArtwork(
  input: MountOptions & {
    type:
      | "image"
      | "on_ground"
      | "item"
      | "animated_item"
      | "animation"
      | "food"
      | "furniture"
      | "block"
      | "grass"
      | "wall"
      | "wearable"
      | "mount";
    source: string | WornTextures;
    key?: string;
    layoutKey?: string;
    itemId?: number;
    direction?: "PlaceLeft" | "PlaceRight";
    grid?: boolean;
    compareKey?: string;
    appearance?: Appearance;
    frame?: number;
    out?: string;
    tileSize?: number[];
    states?: string[];
    duration?: number;
  },
  ctx: ArtToolContext,
  signal?: AbortSignal,
): Promise<Result> {
  const { type, out } = input;
  if (out !== undefined && type !== "image")
    throw Error(
      "INVALID_ACTION: Only type=image accepts out. Remove out and retry. " +
      "Furniture, block, grass and wall previews automatically save a PNG when they create an Art Card.",
    );
  // The workspace and extracted PNG can use different aliases of the same Mac directory.
  const source =
    (type === "image" || type === "on_ground" || type === "animation" || type === "furniture" ||
      type === "block" || type === "grass" || type === "wall") &&
    typeof input.source === "string" &&
    isAbsolute(input.source) &&
    input.source.startsWith(resolve(ctx.cwd) + sep)
      ? portablePath(resolve(ctx.cwd), input.source)
      : input.source;
  if (type === "image" || type === "on_ground" || (type === "animation" && input.frame !== undefined)) {
    if (typeof source !== "string" || !source) throw Error("INVALID_PATH");
    const root = realpathSync.native(ctx.cwd);
    const target = out === undefined
      ? undefined
      : modFile(root, findBoundMod(ctx, root, {}), out, ".png");
    if (extname(source).toLowerCase() !== ".png") throw Error("INVALID_PATH");
    const bytes = typeof input.source === "string" && isAbsolute(input.source)
      ? readRequired(isAbsolute(source) ? dirname(source) : root, resolve(root, source))
      : readArtReference(root, () => findBoundMod(ctx, root, {}), source);
    const image = decodePng(bytes);
    if (type !== "image")
      return groundPreview(ctx, root, image, input.frames, input.frame, input.onGround, signal);
    const { width, height } = image;
    const path = isAbsolute(source) ? source : portablePath(root, resolve(root, source));
    const preview = await previewImage(root, () => findBoundMod(ctx, root, {}), path, bytes, image, input, signal);
    signal?.throwIfAborted();
    return {
      ok: true,
      path: target ? publishArtOutput(root, target, bytes) : path,
      ...(target ? { source: path } : {}),
      width,
      height,
      ...preview,
    };
  }
  const { root, mod, modDir } = binding(ctx);
  const action = "preview";
  if (type === "wearable" || type === "mount") {
    if (!source || typeof source !== "object") throw Error("INVALID_PREVIEW");
    return previewWearable(
      root, mod, source, signal, type === "mount" ? input : undefined,
      input.appearance, type === "wearable" ? input.frame : undefined,
    );
  }
  if (!source || typeof source !== "string") throw Error("INVALID_PATH");
  if (type === "animation") {
    const { frames, actions, duration } = input;
    if (
      !frames ||
      !Number.isSafeInteger(frames) ||
      frames < 1 ||
      (duration !== undefined && (!Number.isFinite(duration) || duration <= 0))
    )
      throw Error("INVALID_PREVIEW");
    const bytes = readArtReference(root, mod, source);
    const sheet = decodePng(bytes);
    const width = sheet.width,
      height = sheet.height / frames;
    if (!Number.isInteger(height)) throw Error("INVALID_PREVIEW");
    const sequences = Object.entries(actions ?? {}).map(([label, rows]) => {
      if (
        !Array.isArray(rows) ||
        !rows.length ||
        rows.some((i) => !Number.isInteger(i) || i < 0 || i >= frames)
      )
        throw Error("INVALID_PREVIEW");
      return { label, frames: rows as number[] };
    });
    // The agent sees each cell once, even when several actions reuse it.
    const cells = Array.from({ length: frames }, (_, i) =>
      cropPixels(sheet, [0, i * height, width, height]),
    );
    const margins = animationMargins(cells);
    const grid = previewGrid(cells);
    const name = basename(source, extname(source));
    const stage = input.onGround === false ? undefined : await loadItemStage(root, mod, signal, "guide");
    signal?.throwIfAborted();
    const html = renderArtCard(
      name,
      undefined,
      bytes,
      1,
      undefined,
      undefined,
      {
        width,
        height,
        frameCount: frames,
        onGround: input.onGround,
        bottomMargin: margins.range,
        baseline: margins.baseline,
        stage,
        duration,
        sequences,
        guide: stage?.guide && encodePng(stage.guide),
      },
    );
    const first = cells[0];
    const scene = stage?.guide && first.rgba.some((a, i) => i % 4 === 3 && a)
      ? guideScene(stage, cropPixels(first, subjectBounds([first], 0)))
      : undefined;
    const caption = [
      "Offline animation preview.",
      `Frame size: ${width} × ${height} px`,
      "Frames: " + frames,
      `Sheet size: ${width} × ${sheet.height} px`,
      margins.caption,
      ...(sequences.length
        ? [
            "Actions:",
            ...sequences.map((a) => a.label + ": " + a.frames.join(", ")),
          ]
        : []),
      grid.reduction,
      `${scene ? "Image 1: " : ""}All frames at ${grid.zoom} zoom, in sprite sheet order.${grid.order}`,
      "Check the alignment, silhouette and outlines.",
    ]
      .filter(Boolean)
      .join("\n");
    const artPreview = [{ image: grid.image, caption }];
    if (scene) {
      const comparison = previewGrid([scene]);
      artPreview.push({
        image: comparison.image,
        caption: [
          `Image 2: Ground comparison at ${comparison.zoom} zoom.`,
          "Left: the vanilla Guide NPC. Right: frame 0 without mirroring.",
          "Both sprites are aligned to the ground for comparison.",
          "This preview does not apply your mod’s drawing code.",
        ].join("\n"),
      });
    }
    const result = {
      ok: true,
      path: portablePath(root, resolve(root, source)),
      card: publishArtOutput(
        root,
        join(mod, ".preview", name + ".modpage.html"),
        Buffer.from(html),
      ),
      width,
      height,
      frameCount: frames,
      artPreview,
      notes: gridNotes(source, sheet),
    };
    const firstLoop = sequences.find(a => a.frames.length > 1);
    const loop = firstLoop ? firstLoop.frames.map(i => cells[i]) : cells;
    if (loop.length < 2 || (sequences.length && !firstLoop)) return result;
    return withAnimationPreview(
      root,
      { ...result, apngAction: sequences.length > 1 ? firstLoop?.label : undefined },
      () => loopApng(loop, duration ?? loop.length / 10),
    );
  }
  if (type === "animated_item") {
    return processAnimatedItem(
      root,
      mod,
      {
        ...input,
        action,
        source,
        modDir,
        type: "item_sheet",
        reference: source,
      },
      signal,
    );
  }
  if (type === "block" || type === "grass" || type === "wall")
    return previewBlock(root, mod, source, type, input.layoutKey, signal);
  if (type === "furniture")
    return previewFurniture(root, mod, { ...input, source }, signal);
  if (type !== "item" && type !== "food") throw Error("INVALID_PREVIEW");
  if (
    Object.entries(input).some(
      ([key, value]) =>
        value !== undefined && !["source", "type"].includes(key),
    )
  )
    throw Error("INVALID_ACTION");
  signal?.throwIfAborted();
  const path = modFile(root, mod, source, ".png");
  const bytes = readRequired(root, path);
  const name = basename(path, extname(path));
  let html: string;
  let artPreview: ArtView[];
  if (type === "food") {
    ({ html, artPreview } = await foodCard(root, mod, path, bytes, signal));
  } else {
    const image = decodePng(bytes);
    const scenes = await itemCardScenes(
      root,
      mod,
      { action, modDir, reference: source, type: "static", itemPreview: {} },
      image,
      image,
      signal,
    );
    html = renderArtCard(name, undefined, bytes, 4, undefined, scenes);
    artPreview = itemPreview(scenes, bytes);
  }
  signal?.throwIfAborted();
  const card = publishArtOutput(
    root,
    join(mod, ".preview", name + ".modpage.html"),
    Buffer.from(html),
  );
  return {
    ok: true,
    path: portablePath(root, path),
    card,
    artPreview,
    notes: gridNotes(source, bytes),
  };
}

export async function processArtwork(
  input: {
    action: string;
    source: string;
    key?: string;
    outline?: "adaptive" | "uniform";
    out: string;
    type?:
      | "image"
      | "item"
      | "animated_item"
      | "food"
      | "furniture"
      | "block"
      | "grass"
      | "wall"
      | "video";
    crop?: number[];
    mode?: ArtParams["mode"];
    map?: object;
    targetColor?: string;
    gradient?: string[];
    mask?: string;
    animation?: ArtParams["animation"];
    frames?: number | number[];
    size?: number[];
    trim?: boolean;
    block?: number;
    palette?: string | string[];
    chromaKey?: string;
    duration?: number;
    strength?: number;
  },
  ctx: ArtToolContext,
  signal?: AbortSignal,
): Promise<Result> {
  const { root, mod, modDir } = binding(ctx);
  const {
    action,
    source,
    out,
    crop,
    mode,
    map,
    targetColor,
    gradient,
    mask,
    animation,
    frames,
    duration,
    strength,
  } = input;
  const type = input.type ?? "image";
  if (action === "outline" || action === "pixelate") {
    if (typeof source !== "string" || !source || !out)
      throw Error("INVALID_PATH");
    const target = modFile(root, mod, out, ".png");
    signal?.throwIfAborted();
    const bytes = readArtReference(root, mod, source);
    const png = await finishPng(root, bytes, input, signal);
    return { ok: true, path: publishArtOutput(root, target, png) };
  }
  if (typeof source !== "string") throw Error("INVALID_PATH");
  if (type === "video") {
    if (action !== "animate") throw Error("INVALID_ACTION");
    if (!source || !out) throw Error("INVALID_PATH");
    return processVideo(root, mod, { ...input, source, out }, signal);
  }
  if (Array.isArray(frames)) throw Error("INVALID_ITEM_ANIMATION");
  if (type === "animated_item") {
    if (action !== "recolor" || crop || animation || strength !== undefined)
      throw Error("INVALID_ACTION");
    return processAnimatedItem(
      root,
      mod,
      {
        ...input,
        source,
        modDir,
        type: "item_sheet",
        reference: source,
        crop: undefined,
        map: map as ArtParams["map"],
      },
      signal,
    );
  }
  if (!source || !out) throw Error("INVALID_PATH");
  if (crop && crop.length !== 4) throw Error("INVALID_CROP");
  const base: ArtParams = {
    action,
    modDir,
    reference: source,
    out,
    type: "static",
    delivery: type === "image" ? "png" : type,
    crop: crop as ArtParams["crop"],
  };
  if (action === "recolor") {
    if (
      animation ||
      frames !== undefined ||
      duration !== undefined ||
      strength !== undefined
    )
      throw Error("INVALID_RECOLOR_OPTIONS");
    return runStaticArtTool(
      {
        ...base,
        mode,
        map: map as ArtParams["map"],
        targetColor,
        gradient,
        mask,
      },
      ctx,
      signal,
    );
  }
  if (
    action !== "animate" ||
    type !== "item" ||
    mode ||
    map ||
    targetColor ||
    gradient ||
    mask
  )
    throw Error("INVALID_ACTION");
  return runArtSheet(
    { ...base, type: "item_sheet", animation, frames, duration, strength },
    ctx,
    signal,
  );
}

// Search only jobs belonging to this mod, including those saved under legacy names.
function videoJob(root: string, mod: string, id: string | undefined) {
  const dir = join(mod, ".preview");
  if (!id || !checkedPath(root, dir, "directory")) throw Error("INVALID_TASK");
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (
      !entry.isDirectory() ||
      !/^video-[A-Za-z0-9_-]{1,100}$/.test(entry.name)
    )
      continue;
    const file = join(dir, entry.name, "task-id.txt");
    if (readChecked(root, file, 160)?.toString() === id)
      return entry.name.slice(6);
  }
  throw Error("INVALID_TASK");
}

export async function generateArtwork(
  input: Command,
  ctx: ArtToolContext,
  pi: ArtSettingsSource,
  signal?: AbortSignal,
): Promise<Result> {
  const { root, mod, modDir } = binding(ctx);
  const {
    type,
    action,
    out,
    source,
    reference,
    firstFrame,
    lastFrame,
    prompt,
    block,
    palette,
    size,
    playerRef,
    chromaKey,
    taskId,
    frames,
  } = input;
  if (input.duration !== undefined && type !== "animated_item")
    throw Error("INVALID_ACTION");
  if (type === "video") {
    const submit = action === "generate";
    if (
      !["generate", "resume", "finish"].includes(action) ||
      (submit && ((!firstFrame && !reference) || taskId)) ||
      size ||
      playerRef ||
      chromaKey ||
      source ||
      (frames && action !== "finish")
    )
      throw Error("INVALID_VIDEO_OPTIONS");
    let target =
      out === undefined ? undefined : modFile(root, mod, out, ".mp4");
    const existing = target && checkedPath(root, target, "file");
    if (submit && !target) throw Error("INVALID_PATH");
    let name = submit
      ? createHash("sha256").update(target!).digest("hex")
      : videoJob(root, mod, taskId);
    if (submit && firstFrame) {
      // Keep incomplete jobs reserved, even if the requested MP4 already exists.
      const base = name;
      for (
        let i = 1;
        checkedPath(
          root,
          join(jobPath(root, mod, "video-", name), "source.mp4"),
          "file",
        );
        i++
      )
        name = base + "-" + i;
      if (existing) target = target!.slice(0, -4) + "_" + randomUUID() + ".mp4";
    }
    const result = await runArtGeneration(
      {
        action: submit ? "generate" : "process",
        video: submit ? "submit" : action === "resume" ? "resume" : "process",
        modDir,
        type: "video",
        reference: reference ?? "",
        source: reference,
        firstFrame,
        lastFrame,
        block,
        prompt,
        palette,
        name,
        frames,
        taskId,
        videoOut: target,
      },
      ctx,
      pi,
      signal,
    );
    delete result.preview;
    return result;
  }
  if (
    (type !== "first_frame" &&
      type !== "image" &&
      type !== "item" &&
      type !== "animated_item" &&
      type !== "furniture" &&
      type !== "block" &&
      type !== "grass" &&
      type !== "wall" &&
      type !== "food") ||
    taskId ||
    frames
  )
    throw Error("INVALID_ACTION");
  const food = type === "food";
  const grass = type === "grass";
  const wall = type === "wall";
  const terrain = grass || wall || type === "block";
  const notes: string[] = [];
  if (wall && reference !== undefined)
    notes.push(
      "NOTE: Walls use the built-in style reference. The supplied reference was ignored.",
    );
  if (grass && reference !== undefined)
    notes.push(
      "NOTE: Grass uses the built-in style reference. The supplied reference was ignored.",
    );
  if (food && reference !== undefined)
    notes.push(
      "NOTE: Food uses the built-in style reference. The supplied reference was ignored.",
    );
  if (food && (size !== undefined || block !== undefined))
    notes.push(
      "NOTE: Food uses a 40 × 126 PNG with 2 × 2 pixel blocks. The supplied size or block was ignored.",
    );
  const common = {
    modDir,
    out,
    palette,
    delivery: type === "image" ? "png" : type,
    duration: input.duration,
    tileSize: input.tileSize,
    states: input.states,
    size: food || type === "furniture" || terrain ? undefined : size,
    block: terrain || food ? undefined : block,
  } as const;
  let result: Result;
  if (action === "generate") {
    if (!out || source) throw Error("INVALID_PATH");
    result = await runArtGeneration(
      {
        ...common,
        action,
        type: "image",
        reference: food || grass || wall ? "" : (reference ?? ""),
        prompt,
        playerRef,
      },
      ctx,
      pi,
      signal,
    );
  } else {
    if (action !== "finish" || !source) throw Error("INVALID_ACTION");
    if (type === "first_frame")
      return finishFirstFrame(
        root,
        mod,
        {
          ...common,
          action,
          type,
          source,
          reference: reference ?? "",
          chromaKey,
        },
        signal,
      );
    const job = dirname(modFile(root, mod, source, ".png"));
    if (type === "animated_item")
      return finishAnimatedItem(
        root,
        mod,
        {
          ...common,
          type,
          modDir,
          action,
          source,
          reference: reference ?? "",
          chromaKey,
        },
        signal,
      );
    if (terrain) {
      result = await finishBlock(
        root,
        mod,
        { source, reference, out, palette, grass, wall },
        signal,
      );
      if (notes.length) result.notes = notes;
      return result;
    }
    if (type === "furniture")
      return finishFurniture(
        root,
        mod,
        { ...common, source, chromaKey },
        signal,
      );
    const saved = join(job, "original.png");
    const original =
      (!food && reference) ||
      (food || checkedPath(root, saved, "file")
        ? portablePath(root, saved)
        : "");
    result = await runStaticArtTool(
      {
        ...common,
        action: "process",
        type: "static",
        reference: original,
        source,
        chromaKey,
      },
      ctx,
      signal,
    );
  }
  if (notes.length) result.notes = notes;
  return result;
}

function recovery(code: string, d: Result) {
  if (code === "INVALID_TILE_SIZE")
    return "Supply tileSize as [width, height] in world tiles.";
  if (code === "VIDEO_TASK_PENDING")
    return "Resume this task with its task ID. Do not submit it again.";
  if (
    code === "VIDEO_RESUME_REQUIRED" ||
    (code === "BAD_VIDEO_DOWNLOAD" && d.taskId)
  )
    return "Use generate_2d_asset with action=resume and the saved task ID. Do not submit again.";
  if (code === "VIDEO_SUBMIT_UNCERTAIN")
    return "Check provider task history. Do not submit again.";
  if (/CANCEL|NOT_CONFIRMED/.test(code))
    return "Stop. Do not retry without a new player request.";
  if (d.ok) return "Review the reported issues before using the output.";
  if (d.raw)
    return "Use action=finish with the saved raw PNG. Supply the original reference when required. Do not regenerate.";
  if (/ARK|VIDEO|OUTPUT_BUSY|OUTPUT_EXISTS|GENERATION/.test(code))
    return "Check provider setup and the saved request or task status. Do not resubmit.";
  return "Check the bound project, file paths and action parameters.";
}

const cardLabels: Record<string, string> = {
  item: "Item Art Card",
  furniture: "Furniture Art Card",
  block: "Block Art Card",
  grass: "Grass Art Card",
  wall: "Wall Art Card",
};

export async function artReply(
  { out, type }: { out?: string; type?: string },
  run: () => Promise<Result>,
) {
  let details: Result;
  try {
    details = await run();
  } catch (error) {
    toolFailure(error);
    const code = error instanceof Error ? error.message : "INVALID_ART_INPUT";
    if (
      ![
        "INVALID_TILE_SIZE",
        "NO_BOUND_MOD",
        "HELPER_READ_ONLY",
        "INPUT_NOT_FOUND",
        "CANCELLED",
      ].includes(code)
    )
      throw error;
    details = { ok: false, code };
  }
  const code = String(details.code ?? "");
  if (
    !details.ok &&
    !details.raw &&
    /^(INVALID_|WRONG_MOD|MASK_SIZE|EMPTY_REFERENCE)/.test(code)
  )
    throw Error(code + ": " + recovery(code, details));
  const status = details.ok
    ? details.warning || details.review
      ? "WARN"
      : "PASS"
    : details.raw || code === "VIDEO_TASK_PENDING"
      ? "PARTIAL"
      : "FAIL";
  const output = details.output ?? details.path;
  const png =
    details.ok && typeof output === "string" && /\.png$/i.test(output);
  const views = png ? details.artPreview as ArtView[] | undefined : undefined;
  delete details.artPreview;
  const gridNote = Array.isArray(details.notes) && details.notes.some(n => n.startsWith("WARN:"));
  const info = [typeof details.gridWarning === "string"
    ? details.gridWarning
    : gridNote && status === "PASS" ? "WARN" : status];
  // With inline images, keep the file links and warnings after the last image.
  const lines: string[] = views?.length ? [] : info;
  if (Array.isArray(details.groundInfo)) {
    lines.push(...details.groundInfo);
    delete details.groundInfo;
  } else if (Buffer.isBuffer(details.imagePreview)) {
    const size = `${details.previewWidth} × ${details.previewHeight} px`;
    const scale = Number(details.scale);
    const source = details.source ?? output;
    const wrap = details.wrap as { count: number; columns: number; unit: string } | undefined;
    if (Array.isArray(details.rect))
      lines.push(`Frame index: ${details.frame}`, `Source rectangle: [${details.rect.join(", ")}]`);
    if (details.logicalGrid) {
      const {columns, rows, block} = details.logicalGrid as {columns:number; rows:number; block:number};
      lines.push(
        `Input only. Logical grid: ${columns} columns × ${rows} rows.`,
        `Each cell represents ${block} × ${block} PNG pixels.`,
        "Coordinates start at (0, 0) in the top left of " + (details.rect ? "this frame." : "the image."),
      );
    } else if (details.compareKey) {
      const position = wrap ? "" : details.stacked ? "Top: " : "Left: ";
      lines.push(
        wrap ? `Comparison texture: ${details.compareKey}` : `${position}Comparison texture (${details.compareKey})`,
        (wrap ? "Input: " : details.stacked ? "Bottom: " : "Right: ") + source,
      );
      if (!details.rect) lines.push(`Comparison size: ${details.comparisonWidth} × ${details.comparisonHeight} px`);
    } else lines.push("Image: " + source);
    if (!details.rect && !details.logicalGrid) lines.push(`Input size: ${details.width} × ${details.height} px`);
    if (wrap) {
      if (details.compareKey) lines.push("Each pair shows the comparison above the input.");
      lines.push(
        "Read from left to right, then top to bottom.",
        `${wrap.count} ${wrap.unit}, ${wrap.columns} per row.`,
      );
    }
    lines.push(`Preview: ${zoomLabel(scale)} nearest-neighbor (${size})`);
    if (wrap) lines.push("The preview is rearranged. Use the original PNG for coordinates.");
    if (details.consistentGrid && !details.rect && !details.logicalGrid)
      lines.push(details.compareKey ? "Input pixel grid: Consistent 2 × 2" : "Pixel grid: Consistent 2 × 2");
    if (out !== undefined) lines.push("Saved original PNG: " + output);
  } else if (
    details.ok &&
    typeof output === "string" &&
    /\.mp4$/i.test(output)
  ) {
    lines.push("Task ID: " + details.taskId);
    const info = details.video as
      import("./battle-video-decode.ts").VideoSource | undefined;
    if (info)
      lines.push(
        "Video: " + info.width + " × " + info.height,
        "Frame rate: " + info.fps + " FPS",
        "Duration: " + Number(info.duration.toFixed(2)) + " s",
        `Source frames: ${info.frameCount} (0–${info.frameCount - 1})`,
      );
    if (info && typeof details.frameSheet === "string")
      lines.push(
        `Frame Sheet: ${frameSheetIndices(info.frameCount).length} evenly sampled frames.`,
        "Labels show the original frame numbers.",
        "You can select any source frame, including frames not shown.",
      );
    lines.push("", "[Source Video](" + markdownPath(output) + ")");
    if (typeof details.frameSheet === "string")
      lines.push("", "[Frame Sheet](" + markdownPath(details.frameSheet) + ")");
    else
      lines.push(
        "NOTE: The source video is available. The numbered frame sheet could not be generated.",
      );
  } else if (
    !details.ok &&
    (details.taskId || code === "VIDEO_SUBMIT_UNCERTAIN")
  ) {
    lines[0] += ": " + code;
    if (details.taskId) lines.push("Task ID: " + details.taskId);
  } else if (png) {
    const cardLabel = cardLabels[type ?? ""] ?? "Art Card";
    if (typeof details.animationPreview === "string") {
      if (details.apngAction) info.push("APNG action: " + details.apngAction);
      lines.push("[Animation preview](" + markdownPath(details.animationPreview) + ")", "");
    }
    if (Array.isArray(details.wearable)) {
      if (details.card) {
        lines.push(
          (details.mount ? "[Mounted character PNG](" : "[Equipped character PNG](") +
            markdownPath(String(details.character)) + ")",
          "",
          (details.mount ? "[Mount Art Card](" : "[Art Card](") +
            markdownPath(String(details.card)) + ")",
        );
        for (const { slot, path } of details.wearable) {
          const label = details.wearable.length === 1 ? "Finished" : slot;
          lines.push("", "[" + label + " PNG](" + markdownPath(path) + ")");
        }
      }
    } else if (
      details.frameCount ||
      (Array.isArray(details.frames) && details.ticksPerFrame)
    ) {
      if (Array.isArray(details.frames))
        info.push(
          (details.trim === false ? "Animation canvas: " : "Frame size: ") +
            details.width + " × " + details.height + " px",
          "Frames: " + details.frames.length,
          "Source frames: " + details.frames.join(", "),
          "Sheet size: " +
            details.width +
            " × " +
            Number(details.height) * details.frames.length + " px",
          ...(details.trim === false
            ? ["Transparent margins are preserved. Check the final frame size and bottom margin after combining the actions."]
            : []),
          "Duration: " + details.duration + " s",
          "Ticks per frame: " + details.ticksPerFrame,
        );
      lines.push(
        "[Animation Art Card](" + markdownPath(String(details.card)) + ")",
        "",
        "[Sprite Sheet PNG](" + markdownPath(output) + ")",
      );
    } else if (typeof details.firstFrame === "string") {
      info.push(
        "Character size: " +
          details.characterWidth +
          " × " +
          details.characterHeight + " px",
        "Animation canvas: " + details.width + " × " + details.height + " px",
        "Video canvas: " + details.canvasWidth + " × " + details.canvasHeight + " px",
      );
      lines.push(
        "[First Frame Card](" + markdownPath(String(details.card)) + ")",
        "",
        "[First Frame PNG](" + markdownPath(details.firstFrame) + ")",
        "",
        "[Game PNG](" + markdownPath(output) + ")",
        "",
        "[Raw PNG](" + markdownPath(String(details.raw)) + ")",
      );
    } else if (details.furniture || details.terrain) {
      if (details.layoutKey) {
        info.push(
          "Layout: " + details.layoutKey,
          `Sheet size: ${details.width} × ${details.height} px`,
          details.wall ? "Wall cell size: 16 × 16 px" : "Tile size: 16 × 16 px",
        );
      } else if (details.wall) {
        info.push(
          "Texture repeat: 2 × 2 wall cells",
          "Wall sheet: 468 × 252 pixels",
        );
      } else if (details.terrain) {
        info.push(
          "Tile size: 16 × 16 pixels",
          "Texture repeat: 4 × 4 tiles",
          `Sheet layout: 4 × 4 pages, 288 × ${details.pageHeight ?? 270} pixels per page.`,
        );
      } else if (!details.assembled) {
        const { width, height, columns, rows } = details.furniture as Record<
          string,
          number
        >;
        info.push(
          `Tile size: ${width} × ${height}`,
          stateLayout(columns, rows),
          "Tile layout: 16 × 16 pixels per cell, 2 pixels between cells.",
        );
      }
      if (typeof details.preview === "string")
        lines.push("[Preview PNG](" + markdownPath(details.preview) + ")");
      lines.push(
        "",
        `[${cardLabel}](` + markdownPath(String(details.card)) + ")",
        "",
        (details.wall ? "[Wall PNG](" : "[Tile PNG](") +
          markdownPath(output) +
          ")",
      );
      if (typeof details.item === "string")
        lines.push("", "[Item PNG](" + markdownPath(details.item) + ")");
    } else if (typeof details.card === "string") {
      lines.push(
        `[${cardLabel}](` + markdownPath(details.card) + ")",
        "",
        "[Finished PNG](" + markdownPath(output) + ")",
      );
    } else {
      lines.push("PNG: " + output);
    }
    if (details.raw && !details.firstFrame)
      lines.push("Raw PNG: " + details.raw);
    if (details.animation) {
      const { frames, ticksPerFrame } = details.animation as {
        frames: number;
        ticksPerFrame: number;
      };
      info.push("Frames: " + frames, "Ticks per frame: " + ticksPerFrame);
    }
    if (details.warning) lines.push(String(details.warning));
    if (Array.isArray(details.issues)) {
      // Keep per-frame diagnostics in details when the preview already explains the grid.
      for (const issue of details.issues)
        if (!gridNote || !String(issue).startsWith("Logical pixel grid mismatch in frame ")) lines.push(issue);
    }
  } else {
    lines[0] += " " + truncate(JSON.stringify(details), 120, 32000);
  }
  let text = lines.join("\n");
  if (
    details.ok &&
    !details.wearable &&
    out &&
    typeof output === "string" &&
    output !== out.replaceAll("\\", "/")
  )
    text += "\nNOTE: OUTPUT_CONFLICT. Renamed to " + output + ".";
  if (Array.isArray(details.notes) && details.notes.length)
    text += "\n" + details.notes.join("\n");
  if (status !== "PASS")
    text += "\nNEXT: " + (details.next || recovery(code, details));
  const inline = details.imagePreview ?? details.frameSheetPng;
  delete details.imagePreview;
  delete details.frameSheetPng;
  const picture = (image: Buffer) => ({
    type: "image" as const,
    mimeType: "image/png" as const,
    data: image.toString("base64"),
  });
  const message = (text: string) => ({ type: "text" as const, text });
  if (views?.length) {
    const content = views.flatMap(({ caption, image }, i) => [
      message(i ? caption : [...info, caption].join("\n")),
      picture(image),
    ]);
    if (text.trim()) content.push(message(text.trim()));
    return { content, details };
  }
  return {
    content: [
      message(text),
      ...(Buffer.isBuffer(inline) ? [picture(inline)] : []),
    ],
    details,
  };
}

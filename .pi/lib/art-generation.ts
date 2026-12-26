import { realpathSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { join } from "node:path";
import { toolFailure } from "./mod-artifacts.ts";
import type { ArtParams } from "./static-art-tool.ts";
import { validateItemPreview } from "./art-item-preview.ts";
import {
  firstFrameTarget,
  firstFrameCanvas,
  generateFirstFrame,
} from "./first-frame.ts";
import { generateAnimatedItem } from "./animated-item.ts";
import {
  furnitureCanvas,
  furnitureLayout,
  furniturePrompt,
  generateFurniture,
} from "./furniture-art.ts";
import {
  blockReference,
  blockPrompt,
  generateBlock,
  generateGrass,
  generateWall,
  missingBlockReference,
} from "./block-art.ts";
import { loadWall } from "./wall-art.ts";
import { loadGrass } from "./grass-art.ts";
import { foodReference } from "./food-art.ts";
import { decodePng } from "./art-png.ts";
import {
  fitReference,
  staticTarget,
  referenceGeometry,
  prepareStaticReference,
  measureGrid,
} from "./static-art.ts";
import {
  artOutput,
  checkedPath,
  findBoundMod,
  getPalette,
  jobPath,
  modFile,
  portablePath,
  readArtReference,
  readPlayerReference,
  readRequired,
  requireArtPrompt,
  type ArtSettingsSource,
  type ArtToolContext,
} from "./art-tool-files.ts";
import {
  failureCode,
  runPaidArtJob,
  type GenerationReceipt,
} from "./paid-art-job.ts";

export function artCanvas(
  width: number,
  height: number,
  override?: unknown,
): [number, number] {
  const scale = Math.ceil(Math.sqrt(921600 / (width * height)));
  const initial =
    width === height && width <= 1024
      ? [1024, 1024]
      : [width * scale, height * scale];
  const [w, h] = initial;
  const suggested = [
    Math.max(w, Math.ceil(h / 3)),
    Math.max(h, Math.ceil(w / 3)),
  ];
  const canvas = override === undefined ? suggested : override;
  if (
    !Array.isArray(canvas) ||
    canvas.length !== 2 ||
    !canvas.every((n) => Number.isSafeInteger(n) && n > 0 && n <= 4096) ||
    canvas[0] < width ||
    canvas[1] < height ||
    canvas[0] * canvas[1] < 921600 ||
    canvas[0] * canvas[1] > 4194304 ||
    Math.max(...canvas) > 3 * Math.min(...canvas)
  )
    throw Error("INVALID_CANVAS");
  return [canvas[0], canvas[1]];
}

let videoModule: Promise<typeof import("./battle-video-tool.ts")> | undefined;

export async function runArtGeneration(
  params: ArtParams,
  ctx: ArtToolContext,
  settings: ArtSettingsSource,
  signal?: AbortSignal,
): Promise<Record<string, unknown>> {
  try {
    const workspace = realpathSync.native(ctx.cwd);
    const mod = findBoundMod(ctx, workspace, params);
    const out = artOutput(workspace, mod, params);
    signal?.throwIfAborted();
    if (params.video) {
      validateItemPreview(params, 0, 0);
      if (params.video === "submit" && params.action !== "generate")
        throw Error("INVALID_ACTION");
      if (params.video === "submit" && !params.firstFrame) {
        const target = measureGrid(
          readArtReference(workspace, mod, params.reference),
          params.block,
        );
        if (!target.visible) throw Error("EMPTY_REFERENCE");
        if (target.uncertain) throw Error("VERIFY_GRID");
      }
      // Concurrent cold imports in Jiti can expose an unfinished module.
      videoModule ??= import("./battle-video-tool.ts").catch((error) => {
        videoModule = undefined;
        throw error;
      });
      const { runBattleVideoTool } = await videoModule;
      return await runBattleVideoTool(
        workspace,
        mod,
        params,
        ctx,
        settings,
        signal,
      );
    }
    if (params.action !== "generate") throw new Error("INVALID_ACTION");
    const first = params.delivery === "first_frame";
    const name =
      params.name ?? (out && createHash("sha256").update(out).digest("hex"));
    // Retain the pending-job key until a PNG exists. A new paid request
    // for a finished pose gets its own receipt and a new output group.
    const job = jobPath(
      workspace,
      mod,
      "art-",
      first && out && checkedPath(workspace, out, "file") ? randomUUID() : name,
    );

    const furniture =
      params.delivery === "furniture" ? furnitureLayout(params) : undefined;
    const terrain = params.delivery === "block";
    if (terrain && !params.reference) throw Error(missingBlockReference);
    const grass = params.delivery === "grass";
    const wall = params.delivery === "wall";
    const builtin = wall
      ? await loadWall(workspace, mod, signal)
      : grass
        ? await loadGrass(workspace, mod, signal)
        : undefined;
    const food = params.delivery === "food";
    const animated = params.delivery === "animated_item";
    const withoutReference =
      !food && !builtin && params.type === "image" && !params.reference;
    const source = builtin
      ? builtin.source
      : food
        ? await foodReference(workspace, mod, signal)
        : withoutReference
          ? first
            ? firstFrameTarget(params)
            : staticTarget(params.size)
          : fitReference(
              readArtReference(workspace, mod, params.reference),
              first ? undefined : params.size,
            );
    const sample =
      first && !withoutReference
        ? firstFrameTarget(params, source)
        : (builtin?.sample ?? (terrain ? blockReference(source) : source));
    let grid = measureGrid(
      sample,
      params.block ?? (first || withoutReference ? 2 : undefined),
    );
    if (params.type === "image" && grid.uncertain)
      grid = measureGrid(sample, 1);
    validateItemPreview(params, grid.width, grid.height);
    if (!first && !withoutReference && !grid.visible)
      throw Error("EMPTY_REFERENCE");
    if (grid.uncertain) throw Error("VERIFY_GRID");
    const canvas = furniture
      ? furnitureCanvas(furniture)
      : artCanvas(
          grid.width,
          grid.height,
          first
            ? firstFrameCanvas(grid.width, grid.height)
            : grass
              ? [1536, 768]
              : food || animated || terrain || wall
                ? [1024, 1024]
                : params.canvas,
        );
    const styleSource = first
      ? fitReference(source, [grid.width, grid.height])
      : furniture && (grid.width > canvas[0] || grid.height > canvas[1])
        ? fitReference(sample, canvas)
        : sample;
    const style = withoutReference
      ? undefined
      : prepareStaticReference(styleSource, canvas);
    const geometry =
      style?.geometry ?? referenceGeometry([grid.width, grid.height], canvas);
    const palette = getPalette(workspace, mod, params.palette);
    if (palette && palette.length > 256) throw new Error("PALETTE_REQUIRED");
    const references = style ? [{ name: "style.png", bytes: style.png }] : [];
    const identity = readPlayerReference(workspace, mod, params.playerRef);
    if (identity) references.push(identity);
    const [x, y, w, h] = geometry.crop;
    const margins = {
      left: x,
      top: y,
      right: canvas[0] - x - w,
      bottom: canvas[1] - y - h,
    };
    let prompt = requireArtPrompt(params.prompt);
    if (terrain) prompt = blockPrompt(prompt);
    if (wall)
      prompt = `Seamless pixel art texture tile for a Terraria background wall.\n\n${prompt}\n\nSingle repeat unit. Orthographic front view.\nMatch the pixel art style of image 1.`;
    if (grass)
      prompt +=
        " Redesign the green grass in image 1. Keep the brown dirt below. Side view, chunky pixel art on a 32 by 16 logical pixel grid. Match the reference scale and placement. One continuous horizontal, seamlessly repeating strip all the way from left to right. Keep the air above transparent. No trees, sky, isolated objects or text.";
    if (furniture) prompt += furniturePrompt(furniture, !!style);
    if (animated)
      prompt +=
        " Create a four-frame pixel art sprite sheet." +
        " Arrange four equal frames in a 2 × 2 grid, in reading order." +
        " Show one continuous animation loop." +
        " Keep the same position, scale, perspective and color palette." +
        " Transparent background. No text or grid lines.";
    if (first) {
      prompt +=
        " Draw one complete full-body pixel art sprite. Use a transparent background. Keep the entire character and equipment inside the image.";
      if (style)
        prompt += " Use image 1 only for pixel art style and pixel scale.";
    }
    if (identity)
      prompt += ` Use image ${references.length} as the primary design reference.`;
    if (palette)
      prompt += " Use this color palette: " + palette.join(", ") + ".";
    if (params.pose)
      prompt += " Side view. Keep the baseline and frame spacing.";
    let mask: Buffer | undefined;
    if (params.mask) {
      mask = readRequired(
        workspace,
        modFile(workspace, mod, params.mask, ".png"),
      );
      const { width, height } = decodePng(mask);
      if (width !== geometry.size[0] || height !== geometry.size[1])
        throw new Error("MASK_SIZE_MISMATCH");
      const selection = measureGrid(mask, grid.block);
      if (
        !selection.visible ||
        selection.origin.some((v, i) => v !== grid.origin[i])
      )
        throw Error("MASK_SIZE_MISMATCH");
      references.push({
        name: "mask.png",
        bytes: prepareStaticReference(mask, canvas).png,
      });
      prompt += " Image " + references.length + " is the edit mask.";
    }
    const metadata = {
      geometry,
      grid,
      margins,
      reference: style
        ? portablePath(workspace, join(job, "original.png"))
        : undefined,
      request: portablePath(workspace, join(job, "request.json")),
    };
    const { finishStaticArt } = await import("./static-art-tool.ts");
    return await runPaidArtJob<GenerationReceipt, Record<string, unknown>>({
      pi: settings,
      ctx,
      workspace,
      job,
      out,
      signal,
      dialog: {
        title: "Generate Terraria art",
        message: references.length
          ? "Send the prompt and reference images to Ark for one paid image?"
          : "Send the prompt to Ark for one paid image?",
      },
      prepare: async () => ({
        canvas,
        references,
        localFiles: [
          ...(style ? [{ name: "original.png", bytes: source }] : []),
          ...(mask ? [{ name: "native-mask.png", bytes: mask }] : []),
        ],
        receipt: (region) => ({
          version: 1,
          region,
          prompt,
          aspectRatio: canvas.join(":"),
          background: terrain || wall ? "opaque" : "transparent",
          geometry,
          masked: !!mask,
          ...(furniture
            ? { tileSize: params.tileSize, states: params.states }
            : {}),
          ...(animated ? { duration: params.duration ?? 0.4 } : {}),
          ...(withoutReference ? { withoutReference: true } : {}),
          palette,
          grid,
          margins,
        }),
      }),
      finish: async (_recipe, bytes, raw) => {
        let result;
        if (first)
          result = await generateFirstFrame(
            workspace,
            mod,
            params,
            bytes,
            withoutReference ? undefined : source,
            palette,
            signal,
          );
        else if (grass || wall)
          result = await (wall ? generateWall : generateGrass)(
            workspace,
            mod,
            out,
            source,
            bytes,
            palette,
            signal,
            style?.png,
          );
        else if (terrain)
          result = await generateBlock(
            workspace,
            mod,
            out,
            source,
            bytes,
            palette,
            signal,
          );
        else if (furniture)
          result = await generateFurniture(
            workspace,
            mod,
            out,
            bytes,
            furniture,
            grid.block,
            palette,
            signal,
          );
        else if (animated)
          result = await generateAnimatedItem(
            workspace,
            mod,
            params,
            bytes,
            geometry.size,
            grid.block,
            palette,
            signal,
          );
        else
          result = await finishStaticArt(
            workspace,
            mod,
            {
              modDir: params.modDir,
              type: params.type === "image" ? "static" : params.type,
              delivery: params.delivery,
              reference: params.reference,
              name: params.name,
              action: "process",
              itemPreview: params.itemPreview,
              source: raw,
              geometry,
              block: grid.block,
            },
            source,
            bytes,
            palette,
            mask,
            signal,
            job,
            out,
          );
        return { ...metadata, raw, ...result };
      },
      failed: (error) => ({
        ok: false,
        ...error,
        ...(error.raw && error.code !== "OUTPUT_EXISTS" ? metadata : {}),
      }),
    });
  } catch (error) {
    toolFailure(error);
    if (
      params.delivery === "block" &&
      error instanceof Error &&
      /^INVALID_(REFERENCE|LAYOUT):/.test(error.message)
    )
      throw error;
    return { ok: false, code: failureCode(error, "INVALID_ART_INPUT", signal) };
  }
}

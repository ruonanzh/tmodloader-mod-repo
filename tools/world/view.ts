import { dirname, join, resolve } from "node:path";
import { encodePng } from "../../.pi/lib/art-png.ts";
import { project } from "../../.pi/lib/mod-artifacts.ts";
import LAYERS from "../../vendor/tedit-web/dbs/LAYERS.js";
import { renderRect } from "../../vendor/tedit-web/rendering/worldRenderer.js";
import { readEditProject, readWorkingWorld } from "./edit-store.mjs";

// Match the World Editor worker’s default map layers.
const mapLayers = {
  [LAYERS.BACKGROUND]: true,
  [LAYERS.WALLS]: true,
  [LAYERS.WALLPAINT]: true,
  [LAYERS.TILES]: true,
  [LAYERS.TILEPAINT]: true,
  [LAYERS.LIQUIDS]: true,
  [LAYERS.WIRES]: false,
};

const maxImageEdge = 1600;

interface WorldViewArgs {
  world: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

function centeredAxis(center: number, size: number, limit: number) {
  const length = Math.min(size, limit);
  return { start: Math.max(0, Math.min(center - Math.floor(length / 2), limit - length)), length };
}

export async function viewWorld(root: string, args: WorldViewArgs) {
  const { x, y, width = 600, height = 360 } = args;
  const whole = x === undefined && y === undefined;
  if (whole && (args.width !== undefined || args.height !== undefined)) {
    throw new Error("Dimensions require center coordinates");
  }
  if (!whole && (x === undefined || y === undefined || !Number.isSafeInteger(x) || !Number.isSafeInteger(y) || x < 0 || y < 0)) {
    throw new Error("Expected paired nonnegative integer center coordinates");
  }
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1) {
    throw new Error("Expected positive integer view dimensions");
  }

  if (typeof args.world !== "string" || !args.world.trim()) throw new Error("Expected a world project manifest path");
  const manifestPath = resolve(root, args.world);
  const projectPath = dirname(dirname(manifestPath));
  if (manifestPath !== join(projectPath, "world", "project.world.json")) {
    throw new Error("Expected a world project manifest path");
  }
  const projectDir = project(root, projectPath);
  const context = readEditProject(join(projectDir, "world", "project.world.json"));
  const { wld } = await readWorkingWorld(context);
  const { header, worldTiles: { tiles } } = wld;
  if (!Number.isFinite(header.worldSurface) || !Number.isFinite(header.rockLayer)) {
    throw new Error("Invalid world layer depth");
  }

  const rect = { x: 0, y: 0, width: tiles.width, height: tiles.height };
  if (x !== undefined && y !== undefined) {
    if (x >= tiles.width || y >= tiles.height) throw new Error("Center coordinates are out of world bounds");
    const horizontal = centeredAxis(x, width, tiles.width);
    const vertical = centeredAxis(y, height, tiles.height);
    Object.assign(rect, { x: horizontal.start, y: vertical.start, width: horizontal.length, height: vertical.length });
  }

  const scale = Math.min(whole ? 1 : 2, maxImageEdge / Math.max(rect.width, rect.height));
  const imageWidth = Math.max(1, Math.round(rect.width * scale));
  const imageHeight = Math.max(1, Math.round(rect.height * scale));
  const rgba = new Uint32Array(imageWidth * imageHeight);
  const columns = Array.from({ length: imageWidth }, (_, col) => Math.floor((col + 0.5) * rect.width / imageWidth));
  let previousY = -1;
  let row = new Uint32Array(0);
  for (let dy = 0; dy < imageHeight; dy++) {
    const tileY = rect.y + Math.floor((dy + 0.5) * rect.height / imageHeight);
    if (tileY !== previousY) {
      row = new Uint32Array(renderRect({ header, tiles }, mapLayers, { ...rect, y: tileY, height: 1 }));
      previousY = tileY;
    }
    for (let dx = 0; dx < imageWidth; dx++) rgba[dy * imageWidth + dx] = row[columns[dx]];
  }
  const png = encodePng({ width: imageWidth, height: imageHeight, rgba: Buffer.from(rgba.buffer) });
  return { ...rect, png };
}

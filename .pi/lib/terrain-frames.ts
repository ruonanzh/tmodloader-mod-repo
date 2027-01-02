// Same neighbor order and deterministic variant selection as Terraria's frames.mjs.
// The values are sampled from the local tModLoader build by GameTables/TerrainFrames.cs.
import { readFileSync } from "node:fs";

type Frame = [number, number];
type Pattern = { width: number; height: number; radix: number; index: string; variants: Frame[][] };
type Terrain = {
  furniture: Record<number, { offsets: number[][]; index: string }>;
  tiles: Record<number, number>;
  walls: Record<number, number>;
  soils: Record<number, number>;
  truncatesWalls: number[];
  patterns: Pattern[];
};

const data: Terrain = JSON.parse(
  readFileSync(new URL("../../docs/game-data/terrain-frames.json", import.meta.url), "utf8"),
);
const patterns = data.patterns.map((p) => ({ ...p, index: Buffer.from(p.index, "base64") }));

type Placement = { style: number; direction: string; width: number; height: number; frames: Frame[][] };
let objects: Map<number, Placement[]> | undefined;

// GetTileDrawData offsets follow the complete placement list, including alternates.
// Decode in export order before selecting a style for an Art Card.
export function furniturePlacements(id: number) {
  const spec = data.furniture[id];
  if (!spec) return [];
  if (!objects) {
    const db: Record<string, { id: number; styles: Placement[] }> = JSON.parse(
      readFileSync(new URL("../../docs/game-data/tile-objects.json", import.meta.url), "utf8"),
    );
    objects = new Map(Object.values(db).map(o => [o.id, o.styles]));
  }
  const choices = Buffer.from(spec.index, "base64");
  let i = 0;
  return (objects.get(id) ?? []).map(style => ({
    ...style,
    cells: style.frames.flat().map(([x, y]) => {
      const [dx, dy, w, h, top] = spec.offsets[choices[i++]];
      return { x, y, rect: [x + dx, y + dy, w, h, top] };
    }),
  }));
}

const around = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
];
const sides = [
  [0, -1],
  [-1, 0],
  [1, 0],
  [0, 1],
];
type Cell = {
  blockId?: number;
  wallId?: number;
  actuated?: boolean;
  invisibleBlock?: boolean;
  invisibleWall?: boolean;
};
type Kind = "tiles" | "walls";

export const variantAt = (x: number, y: number) => (((x * 73856093) ^ (y * 19349663)) >>> 0) % 3;
export const baseMaterial = (id: number) => data.soils[id];
export const framePattern = (kind: Kind, id: number) => patterns[data[kind][id]];

export function frameChoices(
  kind: Kind,
  id: number,
  x: number,
  y: number,
  at: (x: number, y: number) => Cell | undefined,
  layouts?: readonly (number | undefined)[],
) {
  // The sheet layout can be shared. Equality and connectivity use actual tile IDs.
  const p = framePattern(kind, layouts?.[id] ?? id);
  if (!p) return;
  const wall = kind === "walls";
  const soil = data.soils[layouts?.[id] ?? id] ?? id;
  let code = 0,
    multiplier = 1;
  for (const [dx, dy] of wall ? sides : around) {
    const cell = at(x + dx, y + dy);
    if (!cell) return;
    let digit;
    if (wall) {
      digit = Number(
        !cell.invisibleWall && (!!cell.wallId || data.truncatesWalls.includes(cell.blockId ?? -1)),
      );
    } else {
      const other = cell.actuated || cell.invisibleBlock ? undefined : cell.blockId;
      if (p.radix === 2) digit = Number(other === id);
      else if (other === soil) digit = 1;
      else digit = other !== undefined && (id === soil || other === id) &&
        data.soils[layouts?.[other] ?? other] === soil ? 2 : 0;
    }
    code += digit * multiplier;
    multiplier *= p.radix;
  }
  code += ((x % p.width) + (y % p.height) * p.width) * multiplier;
  return p.variants[p.index[code]];
}

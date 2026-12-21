import tileLabels, { ordinaryCandidates } from "../../../docs/game-data/tiles.tsv";
import wallLabels from "../../../docs/game-data/walls.tsv";

// Remaining LabEdit tile rules measured in tModLoader 2026.10.3.1 after content setup.
const nonOrdinary = new Set([127]);
const fallingTiles = new Set([53, 112, 116, 123, 224, 234, 330, 331, 332, 333, 495]);
const anchorTop = new Set([10, 11, 34, 42, 81, 91, 95, 126, 227, 270, 271, 388, 389, 444, 454, 465, 531, 572, 581, 591, 592, 660]);
const sideAnchors = new Set([386, 387]);

const ordinaryTiles = new Set(ordinaryCandidates.filter((id) => !nonOrdinary.has(id)));
const walls = new Set(wallLabels.flatMap((label, id) => label ? [id] : []));

export const rules = { ordinaryTiles, fallingTiles, walls, anchorTop, anchorLeft: sideAnchors, anchorRight: sideAnchors };

export const materials = {
  tile: [...ordinaryTiles].filter((id) => !fallingTiles.has(id)).map((id) => [id, ...tileLabels[id]]),
  wall: [...walls].map((id) => [id, ...wallLabels[id]]),
  liquid: [[1, "Water", "\u6c34"], [2, "Lava", "\u7194\u5ca9"], [3, "Honey", "\u8702\u871c"], [4, "Shimmer", "\u5fae\u5149"]],
};

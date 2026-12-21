import tileLabels, { ordinaryCandidates } from "../../../docs/game-data/tiles.tsv";
import wallLabels from "../../../docs/game-data/walls.tsv";

import { makeEditRules } from "../edit-rules.mjs";

const walls = new Set(wallLabels.flatMap((label, id) => label ? [id] : []));
export const rules = makeEditRules(ordinaryCandidates, walls);
const { ordinaryTiles, fallingTiles } = rules;

export const materials = {
  tile: [...ordinaryTiles].filter((id) => !fallingTiles.has(id)).map((id) => [id, ...tileLabels[id]]),
  wall: [...walls].map((id) => [id, ...wallLabels[id]]),
  liquid: [[1, "Water", "\u6c34"], [2, "Lava", "\u7194\u5ca9"], [3, "Honey", "\u8702\u871c"], [4, "Shimmer", "\u5fae\u5149"]],
};

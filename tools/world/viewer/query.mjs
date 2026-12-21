import itemLabels from "../../../docs/game-data/items.tsv";
import tileLabels from "../../../docs/game-data/tiles.tsv";
import wallLabels from "../../../docs/game-data/walls.tsv";

// TEdit's tile data defines 2x2 chests (21/467) and 3x2 dressers (88).
// Each sprite cell is 16 pixels with two pixels of padding in the saved frame.
const containerWidths = new Map([[21, 2], [467, 2], [88, 3]]);
const containerHeight = 2;
const frameStep = 18;

export function indexChests(tiles, chests) {
  const markers = [];
  const chestAt = new Map();
  for (const { position: { x, y }, name = "", items } of chests) {
    if (x < 0 || y < 0 || x >= tiles.width || y + containerHeight > tiles.height) continue;
    const i = tiles.index(x, y);
    const tileType = tiles.blockId[i];
    const width = containerWidths.get(tileType);
    if (!width || !tiles.hasBlock(i) || x + width > tiles.width) continue;
    const frameX = tiles.frameX[i];
    const style = frameX / (width * frameStep);
    if (style < 0 || !Number.isInteger(style) || tiles.frameY[i] !== 0) continue;

    const marker = { x, y, width, height: containerHeight, tileType, style };
    markers.push(marker);
    const chest = {
      ...marker,
      name,
      items: items.flatMap((item, slot) => {
        if (!item) return [];
        const { id, stack: quantity, prefix } = item;
        const [nameEn, nameZh] = itemLabels[id] ?? [null, null];
        return [{ slot, id, quantity, prefix, nameEn, nameZh }];
      }),
    };
    for (let dx = 0; dx < width; dx++) {
      for (let dy = 0; dy < containerHeight; dy++) {
        const index = tiles.index(x + dx, y + dy);
        if (tiles.hasBlock(index) && tiles.blockId[index] === tileType
          && tiles.frameX[index] === frameX + dx * frameStep && tiles.frameY[index] === dy * frameStep) {
          chestAt.set(index, chest);
        }
      }
    }
  }
  return { markers, chestAt };
}

export function inspectTile({ tiles, chestAt }, x, y) {
  const rawTile = tiles.getTile(x, y);
  const type = rawTile.blockId ?? null;
  const wall = rawTile.wallId ?? 0;
  return {
    tile: {
      ...rawTile,
      active: type !== null,
      type,
      wall,
      liquid: rawTile.liquidAmount ?? 0,
      liquidType: rawTile.liquidType ?? 0,
      tileName: tileLabels[type] ?? null,
      wallName: wallLabels[wall] ?? null,
    },
    chest: chestAt.get(tiles.index(x, y)) ?? null,
  };
}

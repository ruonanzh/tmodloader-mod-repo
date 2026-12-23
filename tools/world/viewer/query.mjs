import { mergeItems } from "./mods.mjs";
import itemLabels from "../../../docs/game-data/items.tsv";
import tileLabels from "../../../docs/game-data/tiles.tsv";
import wallLabels from "../../../docs/game-data/walls.tsv";

// TEdit's tile data defines 2x2 chests (21/467) and 3x2 dressers (88).
// Each sprite cell is 16 pixels with two pixels of padding in the saved frame.
const containerWidths = new Map([[21, 2], [467, 2], [88, 3]]);
const containerHeight = 2;
const frameStep = 18;

function displayItem(item) {
  const id = item.mod && item.mod !== "Terraria" ? item.mod + "/" + item.name : item.id;
  const [nameEn, nameZh] = typeof id === "string" ? [id, id] : itemLabels[id] ?? [null, null];
  return { id, quantity: item.stack ?? 1, prefix: item.prefix ?? 0, nameEn, nameZh };
}

export function indexChests(tiles, chests, modChests = []) {
  const inventories = new Map(modChests.map(c => [tiles.index(c.x, c.y), c.items]));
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

    const slots = mergeItems(items, inventories.get(i));
    const marker = { x, y, width, height: containerHeight, tileType, style };
    markers.push(marker);
    const chest = {
      ...marker,
      name,
      items: slots.flatMap((item, slot) => {
        if (!item) return [];
        return [{ slot, ...displayItem(item) }];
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

export function indexEntities(tiles, entities, modEntities = []) {
  const result = new Map();
  const displays = { 1: "TEItemFrame", 4: "TEWeaponsRack", 6: "TEFoodPlatter" };
  const sizes = { TEItemFrame: [2, 2], TEWeaponsRack: [3, 3] };
  function add(x, y, mod, name, item, state) {
    if (x < 0 || y < 0 || x >= tiles.width || y >= tiles.height) return;
    const entity = { name: mod + "/" + name, state };
    if (item?.id || item?.name) entity.item = displayItem(item);
    const [width, height] = mod === "Terraria" && Object.hasOwn(sizes, name) ? sizes[name] : [1, 1];
    for (let dx = 0; dx < width && x + dx < tiles.width; dx++)
      for (let dy = 0; dy < height && y + dy < tiles.height; dy++)
        result.set(tiles.index(x + dx, y + dy), entity);
  }
  for (const { type, position, item } of entities)
    if (displays[type]) add(position.x, position.y, "Terraria", displays[type], item, {});
  for (const { X, Y, mod, name, item, state } of modEntities)
    add(X, Y, mod, name, item, state);
  return result;
}

export function inspectTile({ tiles, chestAt, entityAt, mods }, x, y) {
  const rawTile = tiles.getTile(x, y);
  const index = tiles.index(x, y);
  const entity = entityAt.get(index);
  const type = rawTile.blockId ?? null;
  const wall = rawTile.wallId ?? 0;
  return {
    tile: {
      ...rawTile,
      ...mods?.inspect(index),
      ...(entity && { entity }),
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

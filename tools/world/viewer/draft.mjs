import { TileFlag as flag } from "./tile-flags.mjs";

const maxArea = 1_000_000;
const maxRectangles = 256;
const fields = ["blockId", "frameX", "frameY", "blockColor", "wallId", "wallColor", "liquidAmount", "liquidType", "flags"];
const blockMask = flag.IS_BLOCK_ACTIVE | flag.SLOPE_MASK | flag.INVISIBLE_BLOCK | flag.FULL_BRIGHT_BLOCK;
const wallMask = flag.INVISIBLE_WALL | flag.FULL_BRIGHT_WALL;

export function protectedCells(tiles, { chests = [], signs = [], entities = [] }) {
  const protectedAt = new Set();
  function add({ position: { x, y } }, width, height) {
    for (let dx = 0; dx < width && x + dx < tiles.width; dx++) {
      for (let dy = 0; dy < height && y + dy < tiles.height; dy++) {
        if (x + dx >= 0 && y + dy >= 0) protectedAt.add(tiles.index(x + dx, y + dy));
      }
    }
  }
  for (const chest of chests) {
    const { x, y } = chest.position;
    add(chest, tiles.blockId[tiles.index(x, y)] === 88 ? 3 : 2, 2);
  }
  for (const sign of signs) add(sign, 2, 2);
  for (const entity of entities) add(entity, 1, 1);
  return protectedAt;
}

function rectangles(cells, height) {
  const sorted = Array.from(cells).sort((a, b) => a - b);
  const result = [];
  const runs = new Map();
  for (let offset = 0; offset < sorted.length;) {
    const start = sorted[offset++];
    const x = Math.floor(start / height);
    const y = start % height;
    let count = 1;
    while (y + count < height && sorted[offset] === start + count) {
      count++;
      offset++;
    }
    const key = y * height + count;
    const previous = runs.get(key);
    if (previous?.x + previous?.width === x) previous.width++;
    else {
      const rect = { x, y, width: 1, height: count };
      result.push(rect);
      runs.set(key, rect);
    }
  }
  return result;
}

// Keep snapshots for large rectangles in bounded typed-array pages. The sparse index
// grows with edited cells and does not allocate storage for untouched world regions.
function snapshotStore(stride, pageSize = 4096) {
  const pages = [];
  const positions = new Map();
  function address(cell) {
    const slot = positions.get(cell);
    return [pages[Math.floor(slot / pageSize)], (slot % pageSize) * stride];
  }
  return {
    has: (cell) => positions.has(cell),
    keys: () => positions.keys(),
    get size() { return positions.size; },
    get(cell, part = 0) {
      const [page, offset] = address(cell);
      const start = offset + part * fields.length;
      return page.subarray(start, start + fields.length);
    },
    set(cell, before, after) {
      if (!positions.has(cell)) {
        const slot = positions.size;
        if (slot % pageSize === 0) pages.push(new Uint16Array(pageSize * stride));
        positions.set(cell, slot);
      }
      const [page, offset] = address(cell);
      page.set(before, offset);
      if (after) page.set(after, offset + fields.length);
    },
    clear() {
      positions.clear();
      pages.length = 0;
    },
  };
}

export function createDraft(tiles, rules, protectedAt = new Set(), { deferLiquidCheck = false, modTiles } = {}) {
  const undo = [];
  const redo = [];
  const original = snapshotStore(fields.length);
  const changed = new Set();
  let stroke = null;

  const arrays = fields.map((field) => tiles[field]);
  const read = (i) => arrays.map((array) => array[i] & 0xffff);
  const tileId = (state) => state[8] & flag.IS_BLOCK_ACTIVE ? state[0] : null;
  const baseId = (i) => original.has(i) ? tileId(original.get(i)) :
    (tiles.flags[i] & flag.IS_BLOCK_ACTIVE ? tiles.blockId[i] : null);
  const complex = (id) => id !== null && !rules.ordinaryTiles.has(id);

  function checkLiquid(before, after, x, y) {
    if (tileId(after) !== null && after[6] !== 0 &&
        (tileId(before) === null || after[6] !== before[6] || after[7] !== before[7])) {
      throw new Error(`Liquid requires an open cell (${x}, ${y})`);
    }
  }

  function write(i, state) {
    arrays.forEach((array, n) => { array[i] = state[n]; });
    const base = original.get(i);
    if (tileId(state) === tileId(base) && state[4] === base[4] &&
        state[6] === base[6] && state[7] === base[7]) changed.delete(i);
    else changed.add(i);
  }

  function checkOperation(operation) {
    const { x, y, width, height, layer, id, amount } = operation ?? {};
    if (![x, y, width, height].every(Number.isSafeInteger) || x <= 0 || y <= 0 ||
        width <= 0 || height <= 0 || width >= tiles.width - x || height >= tiles.height - y) {
      throw new RangeError("Edit rectangle outside editable world bounds");
    }
    if (width * height > maxArea) throw new RangeError("Edit area exceeds 1000000 cells");
    const valid = {
      tile: rules.ordinaryTiles.has(id) && !rules.fallingTiles.has(id),
      wall: rules.walls.has(id),
      liquid: Number.isInteger(id) && id >= 1 && id <= 4,
    };
    if (!Object.hasOwn(valid, layer) || (id !== null && !valid[layer])) {
      throw new RangeError("Invalid edit layer or material ID");
    }
    if (amount !== undefined && !(layer === "liquid" && id !== null && Number.isInteger(amount) && amount >= 1 && amount <= 255)) {
      throw new RangeError("Invalid liquid amount");
    }
  }

  function paint(operation) {
    checkOperation(operation);
    const { x, y, width, height, layer, id, amount = 255 } = operation;
    const updates = snapshotStore(fields.length * 2, Math.min(width * height, 4096));
    for (let dx = x; dx < x + width; dx++) {
      for (let dy = y; dy < y + height; dy++) {
        const i = tiles.index(dx, dy);
        const before = read(i);
        const base = original.has(i) ? original.get(i) : before;
        if (protectedAt.has(i) || complex(tileId(base)) || (base[4] !== 0 && !rules.walls.has(base[4]))) {
          throw new Error(`Protected world cell (${dx}, ${dy})`);
        }
        const after = before.slice();
        if (layer === "tile" && tileId(before) !== id) {
          const above = baseId(i - 1);
          const below = baseId(i + 1);
          const left = baseId(i - tiles.height);
          const right = baseId(i + tiles.height);
          if (base[8] & (flag.ACTUATOR | flag.ACTUATED) || complex(above) || rules.fallingTiles.has(above) ||
              rules.anchorTop?.has(below) || rules.anchorRight?.has(left) || rules.anchorLeft?.has(right) ||
              modTiles?.has(i - 1) || modTiles?.has(i + 1) || modTiles?.has(i - tiles.height) ||
              modTiles?.has(i + tiles.height)) {
            throw new Error(`Protected foreground at (${dx}, ${dy})`);
          }
          after[0] = id ?? 0;
          after[1] = id === tileId(base) ? base[1] : 0;
          after[2] = id === tileId(base) ? base[2] : 0;
          after[3] = id === null ? 0 : base[3];
          after[8] = (before[8] & ~blockMask) |
            (id === null ? 0 : (base[8] & blockMask) | flag.IS_BLOCK_ACTIVE);
        } else if (layer === "wall" && before[4] !== (id ?? 0)) {
          after[4] = id ?? 0;
          after[5] = id === null ? 0 : base[5];
          after[8] = (before[8] & ~wallMask) | (id === null ? 0 : base[8] & wallMask);
        } else if (layer === "liquid") {
          after[6] = id === null ? 0 : amount;
          after[7] = id ?? 0;
        }
        if (!deferLiquidCheck) checkLiquid(base, after, dx, dy);
        if (after.some((value, field) => value !== before[field])) updates.set(i, before, after);
      }
    }
    for (const i of updates.keys()) {
      const before = updates.get(i);
      const after = updates.get(i, 1);
      if (!original.has(i)) original.set(i, before);
      if (stroke) stroke.set(i, stroke.has(i) ? stroke.get(i) : before, after);
      write(i, after);
    }
    if (deferLiquidCheck) return [];
    if (updates.size) {
      redo.length = 0;
      if (!stroke) undo.push(updates);
    }
    return rectangles(updates.keys(), tiles.height);
  }

  function draftOperations() {
    const materials = new Map();
    let area = 0;
    function add(i, layer, id, amount) {
      const key = `${layer}:${id}:${amount}`;
      if (!materials.has(key)) materials.set(key, { layer, id, amount, indices: [] });
      materials.get(key).indices.push(i);
      if (++area > maxArea) throw new RangeError("Edit area exceeds 1000000 cells");
    }
    for (const i of changed) {
      const before = original.get(i);
      const after = read(i);
      const id = tileId(after);
      if (tileId(before) !== id) add(i, "tile", id);
      if (before[4] !== after[4]) add(i, "wall", after[4] || null);
      if (before[6] !== after[6] || before[7] !== after[7]) add(i, "liquid", after[7] || null, after[6] || undefined);
    }
    const operations = [];
    for (const { layer, id, amount, indices } of materials.values()) {
      for (const rect of rectangles(indices, tiles.height)) {
        operations.push({ layer, id, ...rect, ...(amount === undefined ? {} : { amount }) });
        if (operations.length > maxRectangles) throw new RangeError("Expected at most 256 edit rectangles");
      }
    }
    return operations;
  }

  function end() {
    if (stroke?.size) undo.push(stroke);
    stroke = null;
  }

  return function edit(action, operation) {
    let rects = [];
    let operations;
    switch (action) {
      case "begin":
        end();
        stroke = snapshotStore(fields.length * 2, 256);
        break;
      case "paint":
        rects = paint(operation);
        break;
      case "end":
        end();
        break;
      case "undo":
      case "redo": {
        end();
        const source = action === "undo" ? undo : redo;
        const target = action === "undo" ? redo : undo;
        const group = source.pop();
        if (group) {
          const part = action === "undo" ? 0 : 1;
          for (const i of group.keys()) write(i, group.get(i, part));
          rects = rectangles(group.keys(), tiles.height);
          target.push(group);
        }
        break;
      }
      case "draft":
        operations = draftOperations();
        break;
      case "stats": {
        const counts = { tiles: 0, walls: 0, liquids: 0 };
        for (const i of changed) {
          const before = original.get(i);
          const after = read(i);
          checkLiquid(before, after, Math.floor(i / tiles.height), i % tiles.height);
          if (tileId(before) !== tileId(after)) counts.tiles++;
          if (before[4] !== after[4]) counts.walls++;
          if (before[6] !== after[6] || before[7] !== after[7]) counts.liquids++;
        }
        return { counts };
      }
      case "reset": {
        rects = rectangles(changed, tiles.height);
        for (const i of changed) write(i, original.get(i));
        original.clear();
        undo.length = redo.length = 0;
        stroke = null;
        break;
      }
      default:
        throw new Error("Unknown world edit action");
    }
    return { rects, operations, canUndo: undo.length > 0 || Boolean(stroke?.size), canRedo: redo.length > 0, dirty: changed.size > 0 };
  };
}

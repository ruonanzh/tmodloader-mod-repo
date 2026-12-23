export function mergeItems(items, overlay) {
  if (!overlay?.length) return items;
  const slots = items.slice();
  for (const item of overlay) slots[item.slot] = item;
  return slots;
}

// Stable preview colors are independent of the numeric IDs in a particular save.
function color(name, wall) {
  let hash = 0;
  for (const c of name) hash = Math.imul(hash, 31) + c.charCodeAt(0);
  return wall ? 0xff303030 | (hash & 0x4f4f4f) : 0xff808080 | (hash & 0x7f7f7f);
}

export function decodeMods(buffer, tiles) {
  if (!buffer) return;
  const bytes = new Uint8Array(buffer);
  const end = bytes.indexOf(10);
  if (end < 0) throw Error("Invalid mod preview");
  const info = JSON.parse(new TextDecoder().decode(bytes.subarray(0, end)));
  const pages = new Map();
  let offset = (end + 4) & ~3;
  for (const number of info.pages) {
    pages.set(number, new Uint32Array(buffer, offset, 1024));
    offset += 4096;
  }
  const descriptors = new Map();
  for (const [key, name] of Object.entries(info.names))
    descriptors.set(Number(key), { name, color: color(name, (Number(key) & 65535) === 0) });
  const lookup = index => pages.get(index >>> 10)?.[index & 1023] ?? 0;
  function inspect(index) {
    const cell = lookup(index);
    return {
      modTile: descriptors.get(cell & 65535)?.name,
      modWall: descriptors.get(cell & 0xffff0000)?.name,
    };
  }
  function paint(buffer, rect) {
    const pixels = new Uint32Array(buffer);
    for (let x = rect.x; x < rect.x + rect.width; x++) {
      let index = tiles.index(x, rect.y);
      for (let dy = 0; dy < rect.height; dy++, index++) {
        const page = pages.get(index >>> 10);
        if (!page) {
          const skip = 1023 - (index & 1023);
          index += skip;
          dy += skip;
          continue;
        }
        const cell = page[index & 1023];
        if (!cell) continue;
        const block = cell & 65535;
        if (!block && (tiles.hasBlock(index) || tiles.liquidAmount[index])) continue;
        pixels[dy * rect.width + x - rect.x] = descriptors.get(block || (cell & 0xffff0000)).color;
      }
    }
  }
  return { inspect, paint, entities: info.entities, chests: info.chests };
}

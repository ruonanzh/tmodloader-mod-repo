import { crc32, gzipSync, inflateRawSync } from "node:zlib";

const maxBytes = 128 * 1024 * 1024;
const maxNodes = 2_000_000;
const maxDepth = 96;
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const roots = new WeakMap();
const compounds = new WeakMap();
const lists = new WeakMap();
const numberTags = ["", "Int8", "Int16BE", "Int32BE", "BigInt64BE", "FloatBE", "DoubleBE"];
const widths = [0, 1, 2, 4, 8, 4, 8, 4, 2, 5, 1, 4, 4];

function unpackGzip(input) {
  if (!(input instanceof Uint8Array) || input.length < 18 || input.length > maxBytes) {
    throw new RangeError("Invalid TWLD gzip length");
  }
  const bytes = Buffer.from(input);
  if (bytes[0] !== 31 || bytes[1] !== 139 || bytes[2] !== 8 || (bytes[3] & 0xe0)) {
    throw new Error("Invalid TWLD gzip header");
  }
  const end = bytes.length - 8;
  const flags = bytes[3];
  let offset = 10;
  if (flags & 4) offset += 2 + bytes.readUInt16LE(offset);
  for (const flag of [8, 16]) {
    if (!(flags & flag)) continue;
    const terminator = bytes.indexOf(0, offset);
    if (terminator === -1 || terminator >= end) throw new Error("Invalid TWLD gzip header length");
    offset = terminator + 1;
  }
  if (flags & 2) {
    if (offset + 2 > end || bytes.readUInt16LE(offset) !== (crc32(bytes.subarray(0, offset)) & 0xffff)) {
      throw new Error("Invalid TWLD gzip header checksum");
    }
    offset += 2;
  }
  if (offset >= end) throw new Error("Invalid TWLD gzip header length");
  const { buffer, engine } = inflateRawSync(bytes.subarray(offset, end), {
    info: true,
    maxOutputLength: maxBytes,
  });
  if (engine.bytesWritten !== end - offset) throw new Error("Expected a single TWLD gzip member");
  if (bytes.readUInt32LE(end) !== crc32(buffer) || bytes.readUInt32LE(end + 4) !== buffer.length) {
    throw new Error("Invalid TWLD gzip data checksum or size");
  }
  return { compressed: bytes, bytes: buffer, header: bytes.subarray(0, offset) };
}

function countNode(nodes, depth) {
  if (depth > maxDepth) throw new RangeError("TWLD NBT nesting exceeds the supported limit");
  if (nodes > maxNodes) throw new RangeError("TWLD NBT value count exceeds the supported limit");
}

function checkTag(type, emptyList = false) {
  if (type < (emptyList ? 0 : 1) || type >= widths.length) throw new RangeError(`Unknown TWLD NBT tag ${type}`);
}

const typeNames = ["", "byte", "short", "int", "long", "float", "double", "byteArray", "string", "list", "compound", "intArray", "longArray"];

function tagType(value, hint, previous) {
  if (Array.isArray(hint)) return 9;
  if (hint !== undefined) {
    const type = typeNames.indexOf(hint);
    if (type < 1) throw new TypeError(`Unknown TWLD NBT type: ${hint}`);
    return type;
  }
  if (previous) return previous;
  if (typeof value === "boolean") return 1;
  if (typeof value === "number") return Number.isInteger(value) ? 3 : 6;
  if (typeof value === "bigint") return 4;
  if (typeof value === "string") return 8;
  if (value instanceof Uint8Array) return 7;
  if (value instanceof Int32Array) return 11;
  if (value instanceof BigInt64Array) return 12;
  if (Array.isArray(value)) return 9;
  if (value && Object.getPrototypeOf(value) === Object.prototype) return 10;
  throw new TypeError("Expected a TWLD NBT value");
}

// Attach wire types in place. Keep the same JS representation as readTwld for save verification.
export function tag(value, types = {}) {
  let nodes = 0;
  function prepare(entry, type, hint, depth) {
    countNode(++nodes, depth);
    if (type === 10) {
      if (!entry || Object.getPrototypeOf(entry) !== Object.prototype) throw new TypeError("Expected a TWLD NBT compound");
      const fields = compounds.get(entry) ?? new Map();
      for (const name of Object.keys(entry)) {
        const field = fields.get(name);
        const spec = hint && Object.hasOwn(hint, name) ? hint[name] : undefined;
        const id = tagType(entry[name], spec, field?.type);
        entry[name] = prepare(entry[name], id, Array.isArray(spec) ? spec[0] : undefined, depth + 1);
        if (field?.type !== id) fields.set(name, { type: id });
      }
      compounds.set(entry, fields);
    } else if (type === 9) {
      if (!Array.isArray(entry)) throw new TypeError("Expected a TWLD NBT list");
      const old = lists.get(entry);
      if (old && !entry.length && hint === undefined) return entry;
      const elementType = tagType(entry.length ? entry[0] : {}, hint, old?.elementType);
      for (let i = 0; i < entry.length; i++) {
        entry[i] = prepare(entry[i], elementType, undefined, depth + 1);
      }
      if (old?.elementType !== elementType) lists.set(entry, { elementType, rawNaNs: new Map() });
    } else if (type === 7 && Buffer.isBuffer(entry)) {
      return new Uint8Array(entry.buffer, entry.byteOffset, entry.byteLength);
    } else if (type === 1 && typeof entry === "boolean") {
      return Number(entry);
    } else if (type === 1 && Number.isInteger(entry) && entry >= 128 && entry <= 255) {
      return entry - 256; // tML bytes are unsigned, the decoder exposes signed bytes.
    } else if (type === 4 && Number.isSafeInteger(entry)) {
      return BigInt(entry);
    } else if (type === 5 && Number.isFinite(entry) && Number.isFinite(Math.fround(entry))) {
      return Math.fround(entry);
    }
    return entry;
  }

  return prepare(value, 10, types, 0);
}

export function readTwld(input) {
  const source = unpackGzip(input);
  const { bytes } = source;
  let offset = 0;
  let nodes = 0;

  function take(length) {
    if (length < 0 || length > bytes.length - offset) throw new RangeError("Invalid TWLD NBT length");
    const result = offset;
    offset += length;
    return result;
  }

  function string() {
    const length = bytes.readUInt16BE(take(2));
    const start = take(length);
    return decoder.decode(bytes.subarray(start, start + length));
  }

  function number(type) {
    return bytes[`read${numberTags[type]}`](take(widths[type]));
  }

  function typedArray(type) {
    const length = number(3);
    const width = type === 7 ? 1 : type === 11 ? 4 : 8;
    const start = take(length * width);
    if (type === 7) return Uint8Array.from(bytes.subarray(start, offset));
    if (type === 11) return Int32Array.from({ length }, (_, i) => bytes.readInt32BE(start + i * width));
    return BigInt64Array.from({ length }, (_, i) => bytes.readBigInt64BE(start + i * width));
  }

  function payload(type, depth) {
    countNode(++nodes, depth);
    if (numberTags[type]) return number(type);
    switch (type) {
      case 7:
      case 11:
      case 12:
        return typedArray(type);
      case 8:
        return string();
      case 9: {
        const elementType = number(1);
        const length = number(3);
        checkTag(elementType, length === 0);
        if (length < 0 || length > maxNodes - nodes || length * widths[elementType] > bytes.length - offset) {
          throw new RangeError("Invalid TWLD NBT list length");
        }
        const list = [];
        const rawNaNs = new Map();
        for (let index = 0; index < length; index++) {
          const start = offset;
          const value = payload(elementType, depth + 1);
          if (Number.isNaN(value)) rawNaNs.set(index, bytes.subarray(start, offset));
          list.push(value);
        }
        lists.set(list, { elementType, rawNaNs });
        return list;
      }
      case 10: {
        const value = {};
        const fields = new Map();
        for (let fieldType = number(1); fieldType; fieldType = number(1)) {
          checkTag(fieldType);
          const name = string();
          if (fields.has(name)) throw new Error(`Duplicate TWLD NBT field ${JSON.stringify(name)}`);
          const start = offset;
          const entry = payload(fieldType, depth + 1);
          fields.set(name, { type: fieldType, rawNaN: Number.isNaN(entry) ? bytes.subarray(start, offset) : undefined });
          Object.defineProperty(value, name, { value: entry, writable: true, configurable: true, enumerable: true });
        }
        compounds.set(value, fields);
        return value;
      }
      default:
        throw new RangeError(`Unknown TWLD NBT tag ${type}`);
    }
  }

  if (number(1) !== 10) throw new Error("Expected a TWLD NBT root compound");
  const name = string();
  const data = payload(10, 0);
  if (offset !== bytes.length) throw new Error("Trailing TWLD NBT bytes");
  roots.set(data, { ...source, name });
  return data;
}

class NbtWriter {
  bytes = Buffer.allocUnsafe(4096);
  offset = 0;
  nodes = 0;

  reserve(length) {
    const start = this.offset;
    const end = start + length;
    if (end > maxBytes) throw new RangeError("TWLD NBT output exceeds 128 MiB");
    if (end > this.bytes.length) {
      const replacement = Buffer.allocUnsafe(Math.min(maxBytes, Math.max(end, this.bytes.length * 2)));
      this.bytes.copy(replacement, 0, 0, start);
      this.bytes = replacement;
    }
    this.offset = end;
    return start;
  }

  append(bytes) {
    const offset = this.reserve(bytes.length);
    this.bytes.set(bytes, offset);
  }

  string(value) {
    if (typeof value !== "string" || value.length > 0xffff) throw new RangeError("Invalid TWLD NBT string length or type");
    const bytes = Buffer.from(value, "utf8");
    if (bytes.length > 0xffff || decoder.decode(bytes) !== value) throw new RangeError("Invalid TWLD NBT string");
    const offset = this.reserve(2);
    this.bytes.writeUInt16BE(bytes.length, offset);
    this.append(bytes);
  }

  number(type, value) {
    const valid = type === 4 ? typeof value === "bigint" : typeof value === "number";
    if (!valid || (type < 4 && !Number.isInteger(value)) ||
      (type === 5 && Number.isFinite(value) && !Number.isFinite(Math.fround(value)))) {
      throw new RangeError(`Invalid TWLD NBT ${numberTags[type]} value`);
    }
    const offset = this.reserve(widths[type]);
    try {
      this.bytes[`write${numberTags[type]}`](value, offset);
    } catch (cause) {
      throw new RangeError(`Invalid TWLD NBT ${numberTags[type]} value`, { cause });
    }
  }

  typedArray(type, value) {
    const expected = type === 7 ? Uint8Array : type === 11 ? Int32Array : BigInt64Array;
    if (!(value instanceof expected)) throw new TypeError(`Invalid TWLD NBT ${expected.name} value`);
    this.number(3, value.length);
    if (type === 7) {
      this.append(value);
    } else {
      const width = type === 11 ? 4 : 8;
      const start = this.reserve(value.length * width);
      for (let i = 0; i < value.length; i++) {
        if (type === 11) this.bytes.writeInt32BE(value[i], start + i * width);
        else this.bytes.writeBigInt64BE(value[i], start + i * width);
      }
    }
  }

  payload(type, value, depth, rawNaN) {
    countNode(++this.nodes, depth);
    if (rawNaN && Number.isNaN(value)) {
      this.append(rawNaN);
      return;
    }
    if (numberTags[type]) {
      this.number(type, value);
      return;
    }
    switch (type) {
      case 7:
      case 11:
      case 12:
        this.typedArray(type, value);
        break;
      case 8:
        this.string(value);
        break;
      case 9: {
        const list = lists.get(value);
        if (!list) throw new TypeError("List is missing TWLD NBT type metadata");
        if (value.length > maxNodes - this.nodes) throw new RangeError("Invalid TWLD NBT list length");
        checkTag(list.elementType, value.length === 0);
        this.number(1, list.elementType);
        this.number(3, value.length);
        for (let index = 0; index < value.length; index++) {
          this.payload(list.elementType, value[index], depth + 1, list.rawNaNs.get(index));
        }
        break;
      }
      case 10: {
        const fields = compounds.get(value);
        if (!fields) throw new TypeError("Compound is missing TWLD NBT type metadata");
        for (const name of Reflect.ownKeys(value)) {
          if (!fields.has(name)) throw new TypeError(`Field is missing TWLD NBT type metadata: ${String(name)}`);
        }
        for (const [name, { type: fieldType, rawNaN: entryNaN }] of fields) {
          if (!Object.hasOwn(value, name)) continue;
          this.number(1, fieldType);
          this.string(name);
          this.payload(fieldType, value[name], depth + 1, entryNaN);
        }
        this.number(1, 0);
        break;
      }
      default:
        throw new RangeError(`Unknown TWLD NBT tag ${type}`);
    }
  }
}

export function writeTwld(data) {
  const root = roots.get(data);
  if (!root) throw new TypeError("Expected a decoded TWLD root");
  const writer = new NbtWriter();
  writer.number(1, 10);
  writer.string(root.name);
  writer.payload(10, data, 0);
  const bytes = writer.bytes.subarray(0, writer.offset);
  if (bytes.equals(root.bytes)) return Buffer.from(root.compressed);
  const compressed = gzipSync(bytes, { level: 6 });
  if (root.header.length + compressed.length - 10 > maxBytes) throw new RangeError("TWLD gzip output exceeds 128 MiB");
  return Buffer.concat([root.header, compressed.subarray(10)]);
}

// TileIO uses column-major little-endian IDs. Visit occupied cells without
// allocating coordinate strings or JS objects when building the map.
export function visitModLayer(tiles, layer, visit, expected) {
  const bytes = tiles?.[layer + "Data"];
  if (!bytes?.length || !tiles[layer + "Map"]?.length) return;
  const names = new Map(tiles[layer + "Map"].map(e => [e.value & 65535, e]));
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 0;
  let index = 0;
  for (; offset < bytes.length; index++) {
    const id = data.getUint16(offset, true);
    offset += 2;
    if (!id) continue;
    const entry = names.get(id);
    if (!entry) throw new Error(`Unknown ${layer} save ID ${id}`);
    const color = data.getUint8(offset++);
    if (entry.framed) {
      visit(index, entry, color, data.getInt16(offset, true), data.getInt16(offset + 2, true));
      offset += 4;
    } else visit(index, entry, color);
  }
  if (expected !== undefined && index !== expected) throw new Error(`Unexpected ${layer} stream length`);
}

export function readModLayer(tiles, layer, width, height) {
  const cells = new Map();
  visitModLayer(tiles, layer, (index, entry, color, frameX, frameY) => {
    const cell = { name: entry.mod + "/" + entry.name, color };
    if (entry.framed) Object.assign(cell, { frameX, frameY });
    cells.set(`${Math.floor(index / height)},${index % height}`, cell);
  }, width * height);
  return cells;
}

function blockEntry(layer, id, fullName, framed) {
  const [mod, name] = fullName.split("/");
  if (!mod || !name || mod + "/" + name !== fullName) throw new Error("Expected ModName/BlockName");
  const tile = layer === "tile";
  const entry = {
    value: (id << 16) >> 16, mod, name, fallbackID: 0,
    uType: tile ? "ModLoader/UnloadedNonSolidTile" : "ModLoader/UnloadedWall",
    "<type>": "Terraria.ModLoader.IO." + (tile ? "TileEntry" : "WallEntry"),
  };
  if (tile) entry.framed = Number(framed);
  const types = { value: 2, mod: 8, name: 8, fallbackID: 2, uType: 8, "<type>": 8, framed: 1 };
  compounds.set(entry, new Map(Object.keys(entry).map(k => [k, { type: types[k] }])));
  return entry;
}

export function writeModLayer(tiles, layer, cells, width, height) {
  const mapKey = layer + "Map", dataKey = layer + "Data";
  const entries = tiles[mapKey] ?? [];
  if (!cells.size && !entries.length) return;
  const byName = new Map(entries.map(e => [e.mod + "/" + e.name, e]));
  const used = new Set(entries.map(e => e.value & 65535));
  let next = 1;
  const changes = [];
  const framed = new Set();
  for (const [key, cell] of cells) {
    const [x, y] = key.split(",").map(Number);
    if (key !== `${x},${y}` || !Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x >= width || y < 0 || y >= height)
      throw new RangeError(`Invalid ${layer} coordinate ${key}`);
    changes.push([x * height + y, cell]);
    if (layer === "tile" && (cell.frameX != null || cell.frameY != null)) framed.add(cell.name);
  }
  changes.sort((a, b) => a[0] - b[0]);
  let size = width * height * 2;
  for (const [, cell] of changes) {
    if (!byName.has(cell.name)) {
      while (used.has(next)) next++;
      if (next > 65535) throw new RangeError("No free TWLD block ID");
      const entry = blockEntry(layer, next++, cell.name, framed.has(cell.name));
      byName.set(cell.name, entry);
      entries.push(entry);
    }
    // Framing belongs to the mapping, so all cells of the same type share it.
    const entry = byName.get(cell.name);
    if (framed.has(cell.name)) entry.framed = 1;
    size += entry.framed ? 5 : 1;
  }
  const bytes = new Uint8Array(size);
  const data = new DataView(bytes.buffer);
  let extra = 0;
  for (const [index, cell] of changes) {
    const entry = byName.get(cell.name);
    const offset = index * 2 + extra;
    data.setUint16(offset, entry.value, true);
    data.setUint8(offset + 2, cell.color ?? 0);
    extra++;
    if (entry.framed) {
      data.setInt16(offset + 3, cell.frameX ?? 0, true);
      data.setInt16(offset + 5, cell.frameY ?? 0, true);
      extra += 4;
    }
  }
  const fields = compounds.get(tiles);
  fields.set(mapKey, { type: 9 });
  fields.set(dataKey, { type: 7 });
  lists.set(entries, { elementType: 10, rawNaNs: new Map() });
  tiles[mapKey] = entries;
  tiles[dataKey] = bytes;
}

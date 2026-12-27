import { readFileSync } from "node:fs";
import { readFile, readdir, realpath, stat } from "node:fs/promises";
import { join } from "node:path";
import { checkDimensions, encodePng, readPngSize } from "../../.pi/lib/art-png.ts";
import { checkedPath, pathParts } from "../../.pi/lib/art-tool-files.ts";
import { isExcludedInput } from "../../.pi/lib/tml-build.ts";
import { openTextureReader } from "./xnb.mjs";
import { vanillaImagePath } from "../../.pi/lib/game-paths.ts";

const itemGroups = [
  "inventory", "armor", "dye", "miscEquips", "miscDyes", "bank", "bank2", "bank3", "bank4", "research",
];
const identifier = /^[A-Za-z_][A-Za-z0-9_]*$/;
const sourceLimit = 2 * 1024 * 1024;
const imageLimit = 16 * 1024 * 1024;

function names(table) {
  const path = new URL(`../../docs/game-data/${table}.tsv`, import.meta.url);
  try {
    const rows = readFileSync(path, "utf8").trimEnd().split(/\r?\n/).slice(1);
    return new Map(rows.map((row) => {
      const [id, key, en, zh] = row.split("\t", 4);
      return [Number(id), { key, en, zh }];
    }));
  } catch {
    return new Map();
  }
}

const vanilla = { Item: names("items"), Buff: names("buffs") };
// Vanilla PrefixID and localized Prefix resources, tModLoader build 27054496.
const prefixes = [null,
  ["Large", "\u5927"], ["Massive", "\u5de8\u5927"], ["Dangerous", "\u5371\u9669"], ["Savage", "\u51f6\u6b8b"],
  ["Sharp", "\u950b\u5229"], ["Pointy", "\u5c16\u9510"], ["Tiny", "\u5fae\u5c0f"], ["Terrible", "\u53ef\u6015"],
  ["Small", "\u5c0f"], ["Dull", "\u949d"], ["Unhappy", "\u5012\u9709"], ["Bulky", "\u7b28\u91cd"],
  ["Shameful", "\u53ef\u803b"], ["Heavy", "\u91cd"], ["Light", "\u83b1\u7279"], ["Sighted", "\u7cbe\u51c6"],
  ["Rapid", "\u8fc5\u901f"], ["Hasty", "\u6025\u901f"], ["Intimidating", "\u6050\u6016"], ["Deadly", "\u81f4\u547d"],
  ["Staunch", "\u53ef\u9760"], ["Awful", "\u53ef\u754f"], ["Lethargic", "\u65e0\u529b"], ["Awkward", "\u7c97\u7b28"],
  ["Powerful", "\u5f3a\u5927"], ["Mystic", "\u795e\u79d8"], ["Adept", "\u7cbe\u5de7"], ["Masterful", "\u7cbe\u6e5b"],
  ["Inept", "\u7b28\u62d9"], ["Ignorant", "\u65e0\u77e5"], ["Deranged", "\u9519\u4e71"], ["Intense", "\u5a01\u731b"],
  ["Taboo", "\u7981\u5fcc"], ["Celestial", "\u5929\u754c"], ["Furious", "\u72c2\u6012"], ["Keen", "\u9510\u5229"],
  ["Superior", "\u9ad8\u7aef"], ["Forceful", "\u5f3a\u529b"], ["Broken", "\u788e\u88c2"], ["Damaged", "\u7834\u635f"],
  ["Shoddy", "\u7c97\u52a3"], ["Quick", "\u8fc5\u6377"], ["Deadly", "\u81f4\u547d"], ["Agile", "\u7075\u6d3b"],
  ["Nimble", "\u7075\u5de7"], ["Murderous", "\u6b8b\u66b4"], ["Slow", "\u7f13\u6162"], ["Sluggish", "\u8fdf\u949d"],
  ["Lazy", "\u5446\u6ede"], ["Annoying", "\u60f9\u607c"], ["Nasty", "\u51f6\u9669"], ["Manic", "\u72c2\u8e81"],
  ["Hurtful", "\u81f4\u4f24"], ["Strong", "\u5f3a\u52b2"], ["Unpleasant", "\u7c97\u9c81"], ["Weak", "\u8f6f\u5f31"],
  ["Ruthless", "\u65e0\u60c5"], ["Frenzying", "\u66b4\u6012"], ["Godly", "\u795e\u7ea7"], ["Demonic", "\u6076\u9b54"],
  ["Zealous", "\u72c2\u70ed"], ["Hard", "\u575a\u786c"], ["Guarding", "\u5b88\u62a4"], ["Armored", "\u88c5\u7532"],
  ["Warding", "\u62a4\u4f51"], ["Arcane", "\u5965\u79d8"], ["Precise", "\u7cbe\u786e"], ["Lucky", "\u5e78\u8fd0"],
  ["Jagged", "\u952f\u9f7f"], ["Spiked", "\u5c16\u523a"], ["Angry", "\u6124\u6012"], ["Menacing", "\u9669\u6076"],
  ["Brisk", "\u8f7b\u5feb"], ["Fleeting", "\u5feb\u901f"], ["Hasty", "\u6025\u901f"], ["Quick", "\u8fc5\u6377"],
  ["Wild", "\u72c2\u91ce"], ["Rash", "\u9c81\u83bd"], ["Intrepid", "\u52c7\u731b"], ["Violent", "\u66b4\u529b"],
  ["Legendary", "\u4f20\u5947"], ["Unreal", "\u865a\u5e7b"], ["Mythical", "\u795e\u8bdd"], ["Legendary", "\u4f20\u5947"],
];

function projectFile(root, path, maxSize) {
  try {
    const full = join(root, path);
    const info = checkedPath(root, full, "file");
    return info && info.size <= maxSize ? full : null;
  } catch {
    return null;
  }
}

async function* projectFiles(root, dir = "") {
  const files = await readdir(join(root, dir), { withFileTypes: true }).catch(() => []);
  for (const file of files.sort((a, b) => a.name.localeCompare(b.name, "en"))) {
    if (isExcludedInput(file.name)) continue;
    const path = dir ? `${dir}/${file.name}` : file.name;
    if (file.isDirectory()) yield* projectFiles(root, path);
    else if (file.isFile() && /\.(cs|hjson)$/i.test(file.name)) yield path;
  }
}

// Read the standard culture filename and optional dotted localization prefix.
function localizationPath(file) {
  const parts = file.slice(0, -6).split("/");
  for (const [i, part] of parts.entries()) {
    const match = part.match(/^(en-US|zh-Hans)(?:_(.+))?$/);
    if (match) return [match[1], match[2] ?? parts[i + 1] ?? ""];
  }
  return [];
}

// Extract string entries from conventional HJSON localization objects.
function localizationEntries(source, prefix) {
  const values = new Map();
  const token = /\s+|#[^\r\n]*|\/\/[^\r\n]*|\/\*[\s\S]*?\*\/|'''[\s\S]*?'''|"(?:\\.|[^"\\])*"|[{}\[\]:,]|[^\s{}\[\]:,]+/gy;
  let pos = 0;
  function next() {
    while (pos < source.length) {
      token.lastIndex = pos;
      const word = token.exec(source)?.[0];
      if (!word) throw Error("Invalid localization token.");
      pos += word.length;
      if (!/^\s|^#|^\/\//.test(word) && !word.startsWith("/*")) return word;
    }
  }
  let word = next();
  function take() {
    const old = word;
    word = next();
    return old;
  }
  function object(key, close, depth) {
    if (depth > 64) throw Error("Localization nesting is too deep.");
    while (word !== undefined && word !== close) {
      if (word === ",") {
        take();
        continue;
      }
      let part = take();
      if (part.startsWith('"')) part = JSON.parse(part);
      if (word !== ":") throw Error("Expected a localization key.");
      const path = part === "$parentVal" ? key : key ? `${key}.${part}` : part;
      word = next();
      if (word === "{") {
        take();
        object(path, "}", depth + 1);
        continue;
      }
      if (word === "[") {
        let levels = 0;
        do {
          if (word === "[") levels++;
          if (word === "]") levels--;
          take();
        } while (word !== undefined && levels > 0);
        continue;
      }
      if (word?.startsWith('"')) {
        values.set(path, JSON.parse(take()));
      } else if (word?.startsWith("'''")) {
        values.set(path, take().slice(3, -3).trim());
      } else if (word !== undefined) {
        const start = pos - word.length;
        const line = source.slice(start).match(/^[^\r\n]*/)[0];
        values.set(path, line.trim());
        pos = start + line.length;
        word = next();
      }
    }
    if (close !== undefined && take() !== close) throw Error("Unclosed localization object.");
  }
  const braces = word === "{";
  if (braces) take();
  object(prefix, braces ? "}" : undefined, 0);
  return values;
}

function sourceTextures(source, mod) {
  // Keep string tokens intact while removing comments and locating class boundaries.
  const words = source.match(/\/\/[^\r\n]*|\/\*[\s\S]*?\*\/|@?"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[A-Za-z_][A-Za-z0-9_]*|=>|[^\s]/g)
    ?.filter((word) => !word.startsWith("//") && !word.startsWith("/*")) ?? [];
  const namespaces = [];
  for (let i = 0; i < words.length; i++) {
    if (words[i] !== "namespace") continue;
    const parts = [];
    while (identifier.test(words[++i] ?? "")) {
      parts.push(words[i]);
      if (words[i + 1] !== ".") break;
      i++;
    }
    namespaces.push(parts);
  }
  const namespace = namespaces.length === 1 ? namespaces[0] : [];
  const result = [];
  for (let i = 0; i < words.length; i++) {
    if (words[i] !== "class" || !identifier.test(words[i + 1] ?? "")) continue;
    const name = words[++i];
    const declaration = [];
    while (++i < words.length && !["{", ";", "}"].includes(words[i])) declaration.push(words[i]);
    const base = declaration.slice(1).join("").split(",", 1)[0];
    const kind = declaration[0] === ":" && base.match(/(?:^|\.)(ModItem|ModBuff)$/)?.[1];
    if (!kind || words[i] !== "{") continue;
    let depth = 1;
    let key = namespace[0] === mod ? namespace.concat(name).join("/") : null;
    while (++i < words.length && depth > 0) {
      if (words[i] === "{") depth++;
      if (words[i] === "}") depth--;
      if (depth !== 1 || words[i] !== "Texture" || words[i - 1] !== "string") continue;
      const literal = words[i + 1] === "=>" && words[i + 3] === ";" && words[i + 2];
      key = literal ? literal.match(/^"([^"\\]+)"$/)?.[1] ?? null : null;
    }
    i--;
    result.push([`${kind.slice(3)}/${name}`, key]);
  }
  return result;
}

async function modAssets(projectDir, mod, lang) {
  const textures = new Map();
  const localized = new Map();
  const english = new Map();
  if (!projectDir || !identifier.test(mod)) return { textures, localized, english };
  try {
    const project = await realpath(projectDir);
    const root = join(project, "src", mod);
    if (!checkedPath(project, root, "directory")) return { textures, localized, english };
    for await (const path of projectFiles(root)) {
      const file = projectFile(root, path, sourceLimit);
      if (!file) continue;
      try {
        const text = await readFile(file, "utf8");
        if (/\.cs$/i.test(path)) {
          for (const [name, key] of sourceTextures(text, mod)) {
            // Ambiguous declarations cannot establish which sprite the game used.
            textures.set(name, textures.has(name) ? null : key);
          }
        } else {
          const [culture, prefix] = localizationPath(path);
          if (!culture || (lang === "en" && culture !== "en-US")) continue;
          const target = culture === "zh-Hans" ? localized : english;
          for (const [key, value] of localizationEntries(text, prefix)) target.set(key, value);
        }
      } catch {
        // An unavailable file does not keep the other content from being shown.
      }
    }
    return { root, textures, localized, english };
  } catch {
    return { textures, localized, english };
  }
}

function rawImage(bytes) {
  if (bytes.length < 12 || bytes.readInt32LE() !== 1) throw Error("Invalid raw texture.");
  const width = bytes.readInt32LE(4);
  const height = bytes.readInt32LE(8);
  return encodePng({ width, height, rgba: bytes.subarray(12) });
}

export async function playerAssets(summary, { contentDir, contentDirs = contentDir ? [contentDir] : [], projectDir, lang = "en" } = {}) {
  const zh = lang === "zh";
  const warnings = new Set();
  const missingIcons = new Set();
  const icons = new Map();
  const mods = new Map();
  let reader;

  async function xnb(path) {
    const file = await stat(path);
    if (!file.isFile() || file.size > imageLimit) return null;
    reader ??= openTextureReader();
    const { clipped, ...texture } = await reader.read(path, path);
    if (clipped) warnings.add(zh ? "\u4e00\u4e9b\u56fe\u6807\u7684\u989c\u8272\u65e0\u6cd5\u5b8c\u5168\u6062\u590d\u3002" : "Some icon colors could not be fully restored.");
    return encodePng(texture);
  }

  async function vanillaIcon(key) {
    const path = vanillaImagePath(contentDirs, key);
    return path ? xnb(path) : null;
  }

  async function customIcon(key, mod, root) {
    if (!key) return null;
    const parts = pathParts(key);
    if (parts[0] === "Terraria" && parts[1] === "Images" && parts.length > 2)
      return vanillaIcon(parts.slice(2).join("/"));
    if (parts[0] !== mod || parts.length < 2) return null;
    const stem = parts.slice(1).join("/");
    for (const ext of [".png", ".rawimg", ".xnb"]) {
      const path = projectFile(root, stem + ext, imageLimit);
      if (!path) continue;
      if (ext === ".xnb") return xnb(path);
      const bytes = await readFile(path);
      if (ext === ".rawimg") return rawImage(bytes);
      const { width, height } = readPngSize(bytes);
      checkDimensions(width, height);
      return bytes;
    }
    return null;
  }

  async function icon(key, resolveIcon) {
    if (!icons.has(key)) icons.set(key, await resolveIcon().catch(() => null));
    return icons.get(key);
  }

  async function enrich(entry, kind) {
    let label, image;
    if (entry.mod) {
      const { mod, name } = entry;
      if (!mods.has(mod)) mods.set(mod, await modAssets(projectDir, mod, lang));
      const source = mods.get(mod);
      const key = `Mods.${mod}.${kind}s.${name}.DisplayName`;
      label = source.localized.get(key) || source.english.get(key) || `${mod}/${name}`;
      image = await icon(`mod/${mod}/${kind}/${name}`, () => customIcon(source.textures.get(`${kind}/${name}`), mod, source.root));
    } else {
      const name = vanilla[kind].get(entry.id);
      const kindLabel = zh ? (kind === "Item" ? "\u7269\u54c1" : "\u72b6\u6001") : kind;
      label = name?.[lang] || name?.en || name?.key || entry.name || `${kindLabel} #${entry.id}`;
      const key = `${kind}_${entry.id}`;
      image = await icon(key, () => Number.isSafeInteger(entry.id) ? vanillaIcon(key) : Promise.resolve(null));
    }
    if (!image && (contentDirs.length || entry.mod)) missingIcons.add(label);
    const result = { ...entry, label, icon: image };
    if (kind === "Item" && entry.prefix > 0) {
      result.prefixLabel = prefixes[entry.prefix]?.[zh ? 1 : 0]
        ?? `${zh ? "\u524d\u7f00" : "Prefix"} #${entry.prefix}`;
    }
    return result;
  }

  try {
    const items = {};
    for (const group of itemGroups) {
      items[group] = [];
      for (const entry of summary[group] ?? []) items[group].push(await enrich(entry, "Item"));
    }
    const buffs = [];
    for (const entry of summary.buffs ?? []) buffs.push(await enrich(entry, "Buff"));
    if (missingIcons.size && ![...icons.values()].some(Boolean)) {
      warnings.add("Item and buff artwork is unavailable.");
    } else {
      for (const label of missingIcons)
        warnings.add(zh ? `\u56fe\u6807\u4e0d\u53ef\u7528\uff1a${label}\u3002` : `Icon unavailable for ${label}.`);
    }
    return { items, buffs, warnings: [...warnings] };
  } finally {
    await reader?.close();
  }
}

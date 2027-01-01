import { parentPort, workerData } from "node:worker_threads";
import { createHash, randomUUID } from "node:crypto";
import { basename, dirname, join } from "node:path";
import { assetCacheDir, assetCacheStem } from "../.pi/lib/asset-worker.ts";
import { readAssetFrames } from "../.pi/lib/asset-frames.ts";
import {
  readFileSync,
  writeFileSync,
  openSync,
  closeSync,
  renameSync,
  rmSync,
  mkdirSync,
  readdirSync,
  lstatSync,
} from "node:fs";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { readPaths, vanillaContentDirs } from "../.pi/lib/game-paths.ts";
import { desktopDotnet, desktopEnv } from "../.pi/lib/desktop-dotnet.ts";
import { catalog, reader } from "../.pi/lib/asset-table.ts";
import { matchesAssetType, searchAssets } from "../.pi/lib/asset-search.ts";
import { decodePng, encodePng, readPngSize } from "../.pi/lib/art-png.ts";
import { sheet, straightAlpha, previewCapacity } from "./asset-image.ts";

const hash = (data: string | Buffer) =>
  createHash("sha256").update(data).digest("hex");
const json = (file: string) =>
  JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
const dir = (path: string) =>
  lstatSync(path, { throwIfNoEntry: false })?.isDirectory();
const { cwd, params: p } = workerData;
const paths = readPaths(cwd);
const { gameAssembly, gameDir, gameBuild, workshopDir } = paths;
type Row = {
  source: string;
  version: unknown;
  key: string;
  path: string;
};
const assets = new Map<string, Row>();
const overrides = new Set<string>();
function scan(root: string, source: string, version: unknown, overlay = false) {
  function walk(key: string) {
    const path = join(root, key);
    if (!dir(path)) return;
    for (const file of readdirSync(path, { withFileTypes: true })) {
      const name = key + "/" + file.name;
      if (file.isDirectory()) walk(name);
      else if (
        file.isFile() &&
        (source === "vanilla" ? /\.xnb$/i : /\.png$/i).test(name)
      ) {
        const key = name.slice(0, -4);
        if (assets.has(key)) continue;
        if (overlay) overrides.add(key);
        assets.set(key, {
          key,
          path: join(path, file.name),
          source,
          version,
        });
      }
    }
  }
  if (dir(root)) walk("Images");
}
function openReader() {
  const dotnet = desktopDotnet();
  const engine = spawn(dotnet, [reader(cwd)], {
    windowsHide: true,
    env: desktopEnv(dotnet),
    stdio: ["pipe", "pipe", "ignore"],
  });
  const lines = createInterface({ input: engine.stdout })[
    Symbol.asyncIterator
  ]();
  engine.stdin.on("error", () => {});
  engine.on("error", () => engine.stdout.destroy());
  return {
    close: () => engine.stdin.end(),
    async read(path: string) {
      if (/[\r\n]/.test(path)) throw Error("Invalid path");
      engine.stdin.write(path + "\n");
      const line = await lines.next();
      if (line.done) throw Error("Texture reader stopped.");
      const data = JSON.parse(line.value);
      if (data.error) throw Error(data.error);
      return data;
    },
  };
}
let engine: ReturnType<typeof openReader> | undefined;
async function run() {
  const roots = vanillaContentDirs(paths);
  const content = gameDir && roots.at(-1);
  if (
    !content ||
    !gameAssembly ||
    !dir(content) ||
    !dir(join(content, "Images"))
  )
    return {
      status: "FAIL",
      reason: "Game images unavailable.",
      next: "Follow the setup-workspace skill to check the Terraria installation.",
    };
  const source = p.source ?? "vanilla";
  if (source === "vanilla") {
    for (const root of roots) {
      const overlay = root !== content;
      scan(root, source, overlay ? paths.tmlBuild : gameBuild, overlay);
    }
  } else if (
    workshopDir &&
    basename(workshopDir) === "105600" &&
    /^\d{1,20}$/.test(source) &&
    dir(workshopDir)
  ) {
    const root = join(workshopDir, source);
    if (dir(root)) {
      try {
        if (json(join(root, "workshop.json")).ContentType === "ResourcePack")
          scan(
            join(root, "Content"),
            source,
            json(join(root, "pack.json")).Version,
          );
      } catch {
        // An unavailable or incomplete pack has no usable assets.
      }
    }
  }
  const { aliases, dimensions } = await catalog(
    cwd,
    gameAssembly,
    assets.keys(),
  );
  const lower = new Map(
    [...dimensions.keys()].map((k) => [k.toLowerCase(), k]),
  );
  const rows = [...assets.values()];
  function describe(r: Row, actual?: { width: number; height: number }) {
    const tableKey = dimensions.has(r.key)
      ? r.key
      : lower.get(r.key.toLowerCase());
    const expected = overrides.has(r.key)
      ? actual
      : tableKey
        ? dimensions.get(tableKey)
        : undefined;
    let size = r.source === "vanilla" ? expected : undefined;
    if (r.source !== "vanilla")
      try {
        size = readPngSize(readFileSync(r.path));
      } catch {}
    return {
      ...r,
      gameBuild,
      size,
      tableKey,
      expected,
      caseMismatch: !!tableKey && tableKey !== r.key,
    };
  }
  const byKey = (key: string) => assets.get(key);
  if (p.action === "search") {
    const matches = searchAssets(rows, aliases, p.query ?? "", p.type);
    const items = [];
    for (const r of matches) {
      let { size } = describe(r);
      // The base game's size table does not describe replacement textures.
      if (overrides.has(r.key)) {
        try {
          const { width, height } = await (engine ??= openReader()).read(
            r.path,
          );
          size = { width, height };
        } catch {
          // Keep an unreadable result searchable without reporting a false size.
        }
      }
      items.push({
        source: r.source,
        key: r.key,
        score: r.score,
        size,
        names: r.names,
      });
    }
    return {
      status: "PASS",
      gameBuild,
      total: matches.length,
      items,
      message: matches.length
        ? undefined
        : "No file found in this build and source selection.",
    };
  }
  const batch = p.action === "batch";
  const preview = p.action === "preview";
  const byType = (batch || preview) && !p.keys;
  const selection: (Row | undefined)[] = byType
    ? rows
        .filter((r) => matchesAssetType(r.key, p.type))
        .sort((a, b) => a.key.localeCompare(b.key, "en", { numeric: true }))
    : batch || preview
      ? p.keys.map(byKey)
      : [byKey(p.key)];
  const offset = preview ? (p.offset ?? 0) : 0;
  const targets = preview
    ? selection.slice(offset, offset + previewCapacity)
    : selection;
  const total = selection.length;
  const nextOffset =
    offset + targets.length < total ? offset + targets.length : undefined;
  const frames =
    (!preview || p.singleFrame) && !batch ? readAssetFrames(cwd) : undefined;
  const cache = assetCacheDir(cwd);
  for (const path of [dirname(cache), cache]) {
    mkdirSync(path, { recursive: true });
    if (!dir(path)) throw Error("LINK: " + path);
  }
  function publish(path: string, bytes: Buffer | string) {
    const staging = join(cache, randomUUID() + ".tmp");
    const fd = openSync(staging, "wx");
    try {
      try {
        writeFileSync(fd, bytes);
      } finally {
        closeSync(fd);
      }
      renameSync(staging, path);
    } catch (error) {
      rmSync(staging, { force: true });
      throw error;
    }
  }
  async function extract(r: Row) {
    const bytes = readFileSync(r.path),
      digest = hash(bytes);
    const cacheKey = hash(
      JSON.stringify([gameBuild, r.source, r.version, r.key, digest]),
    );
    const names = aliases[lower.get(r.key.toLowerCase()) ?? r.key];
    const base = join(cache, assetCacheStem(r.key, names, cacheKey));
    const png = base + ".png";
    const sidecar = base + ".json";
    for (const path of [png, sidecar]) {
      const stat = lstatSync(path, { throwIfNoEntry: false });
      if (stat && !stat.isFile()) throw Error("LINK: " + path);
    }
    try {
      const metadata = json(sidecar);
      if (
        metadata.sourceSha256 === digest &&
        hash(readFileSync(png)) === metadata.sha256
      ) {
        if (metadata.key !== r.key || metadata.source !== r.source) {
          metadata.key = r.key;
          metadata.source = r.source;
          publish(sidecar, JSON.stringify(metadata));
        }
        return {
          ...describe(r, metadata.size),
          ...metadata,
          png,
          cacheHit: true,
        };
      }
    } catch {}
    let image: Buffer = bytes,
      lost = 0;
    if (r.source === "vanilla") {
      const data = await (engine ??= openReader()).read(r.path);
      if (data.sha256 !== digest) throw Error("Source changed. Retry.");
      const rgba = Buffer.from(data.rgba, "base64");
      lost = straightAlpha(rgba);
      image = encodePng({ ...data, rgba });
    } else decodePng(bytes);
    const metadata = {
      key: r.key,
      source: r.source,
      size: readPngSize(image),
      sha256: hash(image),
      sourceSha256: digest,
      lost,
      warning: lost ? "Colors cannot be fully restored." : undefined,
    };
    publish(png, image);
    publish(sidecar, JSON.stringify(metadata));
    return { ...describe(r, metadata.size), ...metadata, png, cacheHit: false };
  }
  const items = [];
  let missing = 0,
    failed = 0;
  for (const [i, r] of targets.entries()) {
    if (!r) {
      missing++;
      items.push({ missing: p.keys?.[offset + i] ?? p.key });
      continue;
    }
    try {
      const item = await extract(r);
      const frame = frames?.get(r.key);
      if (frame) {
        const [x, y, w, h] = frame.rect;
        const expected = item.expected;
        if (
          source === "vanilla" ||
          (expected?.width === item.size.width &&
            expected.height === item.size.height)
        ) {
          if (
            preview &&
            x >= 0 &&
            y >= 0 &&
            w > 0 &&
            h > 0 &&
            x + w <= item.size.width &&
            y + h <= item.size.height
          )
            item.previewRect = frame.rect;
          const layout = frame.layout;
          if (
            !preview &&
            layout &&
            layout.frameWidth === item.size.width &&
            layout.strideY * layout.frameCount === item.size.height
          )
            item.layout = layout;
        }
      }
      items.push(item);
    } catch (e) {
      failed++;
      items.push({ ...r, error: (e as Error).message });
    }
  }
  const success = items.length - missing - failed;
  const status = !targets.length
    ? "PASS"
    : !success
      ? "FAIL"
      : missing + failed
        ? "PARTIAL"
        : items.some((x) => x.warning)
          ? "WARN"
          : "PASS";
  const result = {
    status,
    success,
    missing,
    failed,
    next:
      targets.length && (!success || failed + missing)
        ? "Check the requested assets and their source files. Then repeat the failed operation."
        : undefined,
  };
  if (p.action === "info" || p.action === "extract")
    return { status, item: items[0], next: result.next };
  if (batch) {
    const manifest = join(cache, randomUUID() + ".json");
    publish(
      manifest,
      JSON.stringify({ ...result, source, gameBuild, items }, null, 2),
    );
    return {
      ...result,
      manifest,
      warnings: items.filter((x) => x.warning).length,
    };
  }
  const page = { ...result, items, offset, total, nextOffset };
  if (preview && success) {
    const prefix = byType && targets[0]?.key.match(/^(.*_)\d+$/)?.[1];
    const numbered =
      prefix &&
      targets.every((r) => r?.key.match(/^(.*_)\d+$/)?.[1] === prefix);
    const { scales, bytes } = sheet(
      items.flatMap((x, i) =>
        x.png
          ? [
              {
                source,
                png: x.png,
                rect: x.previewRect,
                position: numbered
                  ? Number(x.key.slice(prefix.length))
                  : offset + i + 1,
              },
            ]
          : [],
      ),
    );
    const path = join(cache, "preview-" + hash(bytes) + ".png");
    publish(path, bytes);
    return {
      ...page,
      keyFormat: numbered ? prefix + "<number>" : undefined,
      preview: path,
      scales,
      legend: "V vanilla, W workshop",
    };
  }
  return page;
}
run()
  .finally(() => engine?.close())
  .then((data) => parentPort!.postMessage(data))
  .catch((e) => {
    throw e;
  });

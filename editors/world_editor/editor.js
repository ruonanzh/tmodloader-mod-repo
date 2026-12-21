const copy = {
  "en-US": {
    title: "Terraria world map", map: "World map", toolbar: "Map controls", zoom: "Zoom",
    zoomIn: "Zoom in", zoomOut: "Zoom out", spawn: "Center on spawn", fit: "Fit world", reload: "Refresh map",
    coordinates: "Tile coordinates", spawnLabel: "Spawn", scope: ".twld excluded",
    scopeDetail: "Modded content stored in .twld is excluded.",
    help: "Drag or use arrow keys to pan. Use + or − to zoom, Home to center on spawn, and F to fit the world.",
    loading: "Loading map…", decoding: "Rendering terrain…", api: "This app cannot open the map viewer.",
    manifest: "This world project could not be read.", read: "The map could not be read. Refresh to try again.",
    large: "This map exceeds the app’s file size limit.", decode: "The world could not be rendered.",
    cacheMissing: "Ask the agent to prepare the map preview.",
    cacheInvalid: "Ask the agent to regenerate the map preview, then refresh.",
  },
  "zh-CN": {
    title: "\u6cf0\u62c9\u745e\u4e9a\u4e16\u754c\u5730\u56fe", map: "\u4e16\u754c\u5730\u56fe", toolbar: "\u5730\u56fe\u63a7\u4ef6", zoom: "\u7f29\u653e",
    zoomIn: "\u653e\u5927", zoomOut: "\u7f29\u5c0f", spawn: "\u56de\u5230\u51fa\u751f\u70b9", fit: "\u67e5\u770b\u5168\u56fe", reload: "\u5237\u65b0\u5730\u56fe",
    coordinates: "\u56fe\u683c\u5750\u6807", spawnLabel: "\u51fa\u751f\u70b9", scope: "\u4e0d\u542b .twld \u5185\u5bb9",
    scopeDetail: "\u5730\u56fe\u4e0d\u663e\u793a\u4fdd\u5b58\u5728 .twld \u6587\u4ef6\u4e2d\u7684\u6a21\u7ec4\u5185\u5bb9。",
    help: "\u62d6\u52a8\u5730\u56fe\u6216\u6309\u65b9\u5411\u952e\u5e73\u79fb。\u6309\u52a0\u53f7\u6216\u51cf\u53f7\u7f29\u653e，\u6309 Home \u56de\u5230\u51fa\u751f\u70b9，\u6309 F \u67e5\u770b\u5168\u56fe。",
    loading: "\u6b63\u5728\u52a0\u8f7d\u5730\u56fe…", decoding: "\u6b63\u5728\u7ed8\u5236\u5730\u5f62…", api: "\u6b64\u5e94\u7528\u65e0\u6cd5\u6253\u5f00\u5730\u56fe\u67e5\u770b\u5668。",
    manifest: "\u65e0\u6cd5\u8bfb\u53d6\u6b64\u4e16\u754c\u9879\u76ee。", read: "\u65e0\u6cd5\u8bfb\u53d6\u5730\u56fe，\u8bf7\u5237\u65b0\u91cd\u8bd5。",
    large: "\u5730\u56fe\u8d85\u8fc7\u4e86\u5e94\u7528\u7684\u6587\u4ef6\u5927\u5c0f\u9650\u5236。", decode: "\u65e0\u6cd5\u7ed8\u5236\u6b64\u4e16\u754c。",
    cacheMissing: "\u8bf7\u8ba9\u52a9\u624b\u51c6\u5907\u5730\u56fe\u9884\u89c8。", cacheInvalid: "\u8bf7\u8ba9\u52a9\u624b\u91cd\u65b0\u751f\u6210\u5730\u56fe\u9884\u89c8，\u518d\u5237\u65b0\u5730\u56fe。",
  },
  "zh-TW": {
    title: "\u6cf0\u62c9\u745e\u4e9e\u4e16\u754c\u5730\u5716", map: "\u4e16\u754c\u5730\u5716", toolbar: "\u5730\u5716\u63a7\u5236\u9805", zoom: "\u7e2e\u653e",
    zoomIn: "\u653e\u5927", zoomOut: "\u7e2e\u5c0f", spawn: "\u56de\u5230\u51fa\u751f\u9ede", fit: "\u67e5\u770b\u5168\u5716", reload: "\u91cd\u65b0\u6574\u7406\u5730\u5716",
    coordinates: "\u5716\u683c\u5ea7\u6a19", spawnLabel: "\u51fa\u751f\u9ede", scope: "\u4e0d\u542b .twld \u5167\u5bb9",
    scopeDetail: "\u5730\u5716\u4e0d\u986f\u793a\u5132\u5b58\u5728 .twld \u6a94\u6848\u4e2d\u7684\u6a21\u7d44\u5167\u5bb9。",
    help: "\u62d6\u66f3\u5730\u5716\u6216\u6309\u65b9\u5411\u9375\u5e73\u79fb。\u6309\u52a0\u865f\u6216\u6e1b\u865f\u7e2e\u653e，\u6309 Home \u56de\u5230\u51fa\u751f\u9ede，\u6309 F \u67e5\u770b\u5168\u5716。",
    loading: "\u6b63\u5728\u8f09\u5165\u5730\u5716…", decoding: "\u6b63\u5728\u7e6a\u88fd\u5730\u5f62…", api: "\u6b64\u61c9\u7528\u7a0b\u5f0f\u7121\u6cd5\u958b\u555f\u5730\u5716\u6aa2\u8996\u5668。",
    manifest: "\u7121\u6cd5\u8b80\u53d6\u6b64\u4e16\u754c\u5c08\u6848。", read: "\u7121\u6cd5\u8b80\u53d6\u5730\u5716，\u8acb\u91cd\u65b0\u6574\u7406\u518d\u8a66\u4e00\u6b21。",
    large: "\u5730\u5716\u8d85\u904e\u4e86\u61c9\u7528\u7a0b\u5f0f\u7684\u6a94\u6848\u5927\u5c0f\u9650\u5236。", decode: "\u7121\u6cd5\u7e6a\u88fd\u6b64\u4e16\u754c。",
    cacheMissing: "\u8acb\u8b93\u52a9\u7406\u6e96\u5099\u5730\u5716\u9810\u89bd。", cacheInvalid: "\u8acb\u8b93\u52a9\u7406\u91cd\u65b0\u7522\u751f\u5730\u5716\u9810\u89bd，\u518d\u91cd\u65b0\u6574\u7406\u5730\u5716。",
  },
};

const interactionCopy = {
  "en-US": {
    panMode: "Pan", selectMode: "Select rectangle", modes: "Map interaction",
    jump: "Jump", jumpTile: "Jump to tile", selection: "Selection",
    clear: "Clear selection", agentDraft: "Instruction for the agent", describe: "Ask a question or request a change in this area.",
    send: "Send to Agent", sending: "Sending…", sent: "Sent to the agent.",
    sendFailed: "Could not send the instruction.", unavailable: "Open the world project in an agent session to send instructions.", AGENT_BUSY: "The agent is busy. Try again when it finishes.",
    NO_SESSION: "Open an agent session for this world project.", NOT_ALLOWED: "This viewer cannot send instructions.", TOO_LONG: "Shorten the instruction and try again.",
    INVALID_WORLD: "The world project path is unavailable.", INVALID_SELECTION: "Select an area of the map first.", EMPTY_MESSAGE: "Enter an instruction for the agent.",
    chest: "Chest", tile: "Tile",
    block: "Block", wall: "Wall", liquid: "Liquid",
    none: "None", closeInspect: "Close tile details", inspecting: "Reading tile…",
    inspectFailed: "Could not read the tile.", emptyChest: "This container is empty.", water: "Water",
    lava: "Lava", honey: "Honey", shimmer: "Shimmer",
    dresser: "Dresser", help: "Drag to pan or select tiles in the active mode. Use arrow keys to pan, + or − to zoom, Home to center on spawn, F to fit the world, and Esc to clear the selection.",
  },
  "zh-CN": {
    panMode: "\u5e73\u79fb", selectMode: "\u9009\u62e9\u77e9\u5f62\u533a\u57df", modes: "\u5730\u56fe\u64cd\u4f5c",
    jump: "\u8df3\u8f6c", jumpTile: "\u8df3\u8f6c\u5230\u56fe\u683c", selection: "\u9009\u533a",
    clear: "\u6e05\u9664\u9009\u533a", agentDraft: "\u7ed9\u52a9\u624b\u7684\u6307\u4ee4", describe: "\u8be2\u95ee\u6b64\u533a\u57df\u7684\u60c5\u51b5\uff0c\u6216\u63cf\u8ff0\u8981\u505a\u7684\u4fee\u6539\u3002",
    send: "\u53d1\u9001\u7ed9\u52a9\u624b", sending: "\u6b63\u5728\u53d1\u9001…", sent: "\u5df2\u53d1\u9001\u7ed9\u52a9\u624b\u3002",
    sendFailed: "\u65e0\u6cd5\u53d1\u9001\u6307\u4ee4\u3002", unavailable: "\u8bf7\u5728\u52a9\u624b\u4f1a\u8bdd\u4e2d\u6253\u5f00\u4e16\u754c\u9879\u76ee\uff0c\u4ee5\u53d1\u9001\u6307\u4ee4\u3002", AGENT_BUSY: "\u52a9\u624b\u6b63\u5728\u5904\u7406\u4efb\u52a1\uff0c\u8bf7\u7a0d\u540e\u91cd\u8bd5\u3002",
    NO_SESSION: "\u8bf7\u4e3a\u6b64\u4e16\u754c\u9879\u76ee\u6253\u5f00\u52a9\u624b\u4f1a\u8bdd\u3002", NOT_ALLOWED: "\u5f53\u524d\u67e5\u770b\u5668\u65e0\u6cd5\u53d1\u9001\u6307\u4ee4\u3002", TOO_LONG: "\u8bf7\u7f29\u77ed\u6307\u4ee4\u540e\u91cd\u8bd5\u3002",
    INVALID_WORLD: "\u65e0\u6cd5\u53d6\u5f97\u4e16\u754c\u9879\u76ee\u8def\u5f84\u3002", INVALID_SELECTION: "\u8bf7\u5148\u5728\u5730\u56fe\u4e0a\u9009\u62e9\u533a\u57df\u3002", EMPTY_MESSAGE: "\u8bf7\u8f93\u5165\u7ed9\u52a9\u624b\u7684\u6307\u4ee4\u3002",
    chest: "\u7bb1\u5b50", tile: "\u56fe\u683c",
    block: "\u65b9\u5757", wall: "\u5899", liquid: "\u6db2\u4f53",
    none: "\u65e0", closeInspect: "\u5173\u95ed\u56fe\u683c\u8be6\u60c5", inspecting: "\u6b63\u5728\u8bfb\u53d6\u56fe\u683c…",
    inspectFailed: "\u65e0\u6cd5\u8bfb\u53d6\u6b64\u56fe\u683c\u3002", emptyChest: "\u5bb9\u5668\u4e3a\u7a7a\u3002", water: "\u6c34",
    lava: "\u7194\u5ca9", honey: "\u8702\u871c", shimmer: "\u5fae\u5149",
    dresser: "\u68b3\u5986\u53f0", help: "\u62d6\u52a8\u4ee5\u5e73\u79fb\u6216\u9009\u62e9\u56fe\u683c\u3002\u6309\u65b9\u5411\u952e\u5e73\u79fb\uff0c\u6309 + \u6216 − \u7f29\u653e\uff0c\u6309 Home \u56de\u5230\u51fa\u751f\u70b9\uff0c\u6309 F \u67e5\u770b\u5168\u56fe\uff0c\u6309 Esc \u6e05\u9664\u9009\u533a\u3002",
  },
  "zh-TW": {
    panMode: "\u5e73\u79fb", selectMode: "\u9078\u53d6\u77e9\u5f62\u5340\u57df", modes: "\u5730\u5716\u64cd\u4f5c",
    jump: "\u8df3\u8f49", jumpTile: "\u8df3\u8f49\u5230\u5716\u683c", selection: "\u9078\u53d6\u7bc4\u570d",
    clear: "\u6e05\u9664\u9078\u53d6\u7bc4\u570d", agentDraft: "\u7d66\u52a9\u7406\u7684\u6307\u4ee4", describe: "\u8a62\u554f\u6b64\u5340\u57df\u7684\u60c5\u6cc1\uff0c\u6216\u63cf\u8ff0\u8981\u505a\u7684\u4fee\u6539\u3002",
    send: "\u50b3\u9001\u7d66\u52a9\u7406", sending: "\u6b63\u5728\u50b3\u9001…", sent: "\u5df2\u50b3\u9001\u7d66\u52a9\u7406\u3002",
    sendFailed: "\u7121\u6cd5\u50b3\u9001\u6307\u4ee4\u3002", unavailable: "\u8acb\u5728\u52a9\u7406\u5de5\u4f5c\u968e\u6bb5\u4e2d\u958b\u555f\u4e16\u754c\u5c08\u6848\uff0c\u4ee5\u50b3\u9001\u6307\u4ee4\u3002", AGENT_BUSY: "\u52a9\u7406\u6b63\u5728\u8655\u7406\u5de5\u4f5c\uff0c\u8acb\u7a0d\u5f8c\u518d\u8a66\u3002",
    NO_SESSION: "\u8acb\u70ba\u6b64\u4e16\u754c\u5c08\u6848\u958b\u555f\u52a9\u7406\u5de5\u4f5c\u968e\u6bb5\u3002", NOT_ALLOWED: "\u76ee\u524d\u7684\u6aa2\u8996\u5668\u7121\u6cd5\u50b3\u9001\u6307\u4ee4\u3002", TOO_LONG: "\u8acb\u7e2e\u77ed\u6307\u4ee4\u5f8c\u518d\u8a66\u3002",
    INVALID_WORLD: "\u7121\u6cd5\u53d6\u5f97\u4e16\u754c\u5c08\u6848\u8def\u5f91\u3002", INVALID_SELECTION: "\u8acb\u5148\u5728\u5730\u5716\u4e0a\u9078\u53d6\u5340\u57df\u3002", EMPTY_MESSAGE: "\u8acb\u8f38\u5165\u7d66\u52a9\u7406\u7684\u6307\u4ee4\u3002",
    chest: "\u7bb1\u5b50", tile: "\u5716\u683c",
    block: "\u78da\u584a", wall: "\u7246", liquid: "\u6db2\u9ad4",
    none: "\u7121", closeInspect: "\u95dc\u9589\u5716\u683c\u8a73\u7d30\u8cc7\u6599", inspecting: "\u6b63\u5728\u8b80\u53d6\u5716\u683c…",
    inspectFailed: "\u7121\u6cd5\u8b80\u53d6\u9019\u500b\u5716\u683c\u3002", emptyChest: "\u5bb9\u5668\u662f\u7a7a\u7684\u3002", water: "\u6c34",
    lava: "\u5ca9\u6f3f", honey: "\u8702\u871c", shimmer: "\u5fae\u5149",
    dresser: "\u68b3\u599d\u53f0", help: "\u62d6\u66f3\u4ee5\u5e73\u79fb\u6216\u9078\u53d6\u5716\u683c\u3002\u6309\u65b9\u5411\u9375\u5e73\u79fb\uff0c\u6309 + \u6216 − \u7e2e\u653e\uff0c\u6309 Home \u56de\u5230\u51fa\u751f\u9ede\uff0c\u6309 F \u67e5\u770b\u5168\u5716\uff0c\u6309 Esc \u6e05\u9664\u9078\u53d6\u7bc4\u570d\u3002",
  },
};

const {
  openView, fitWorld, fitScale, centerSpawn, centerTile, resize, pan, zoomAt, tileAt, mapPoint,
  selectionBounds, chestMarker, chestAt, MAX_SCALE,
} = globalThis.WorldViewport;
const $ = (id) => document.getElementById(id);
const canvas = $("map");
const context = canvas.getContext("2d");
const buttons = {
  zoomIn: $("zoom-in"), zoomOut: $("zoom-out"), spawn: $("spawn"), fit: $("fit"), reload: $("reload"),
  panMode: $("pan-mode"), selectMode: $("select-mode"),
};
const agentDraft = $("agent-draft");
const jumpX = $("jump-x");
const jumpY = $("jump-y");
const reads = new Map();
const pointers = new Map();
const ZOOM_STEP = Math.SQRT2;
const DRAG_THRESHOLD = 4;

let language = "en-US";
let strings = { ...copy[language], ...interactionCopy[language] };
let percent = percentFormatter();
let initialized = false;
let writable = false;
let worldPath = "";
let status = { key: "loading" };
let loader;
let requestSequence = 0;
let artwork;
let decoder;
let view;
let hover;
let hoverTile;
let hoverResult;
let hoverRequest;
let inspector;
let chests = [];
let mode = "pan";
let selection;
let selecting;
let agentState = { status: "idle" };
let animation = 0;

const agent = globalThis.WorldAgent.create({
  sendMessage: (message) => window.parent.postMessage(message, "*"),
  onState(next) {
    agentState = next;
    if (next.status === "sent" && agentDraft.value === next.draft) agentDraft.value = "";
    renderAgent();
  },
});

function percentFormatter() {
  return new Intl.NumberFormat(language, { style: "percent", maximumFractionDigits: 2 });
}

function setState(key, detail = "", error = false) {
  status = { key, detail, error };
  renderStatus();
}

function renderStatus() {
  const state = $("state");
  state.hidden = !status.key;
  state.toggleAttribute("data-error", status.error);
  $("state-title").textContent = strings[status.key] ?? "";
  $("state-detail").textContent = status.detail ?? "";
  $("state-detail").hidden = !status.detail;
}

function applyPreferences(message) {
  if (message.theme === "light" || message.theme === "dark") document.body.dataset.theme = message.theme;
  if (typeof message.fontFamily === "string" && message.fontFamily) document.body.style.setProperty("--app-font", message.fontFamily);
  if (Object.hasOwn(copy, message.language)) language = message.language;
  strings = { ...copy[language], ...interactionCopy[language] };
  percent = percentFormatter();
  document.documentElement.lang = language;
  document.title = strings.title;
  $("toolbar").setAttribute("aria-label", strings.toolbar);
  $("zoom-controls").setAttribute("aria-label", strings.zoom);
  $("mode-controls").setAttribute("aria-label", strings.modes);
  canvas.setAttribute("aria-label", strings.map);
  $("map-help").textContent = strings.help;
  $("coordinates").title = strings.coordinates;
  $("spawn-label").textContent = strings.spawnLabel;
  $("scope-note").textContent = strings.scope;
  $("scope-note").title = strings.scopeDetail;
  for (const element of document.querySelectorAll("[data-copy]")) element.textContent = strings[element.dataset.copy];
  for (const element of document.querySelectorAll("[data-label]")) element.setAttribute("aria-label", strings[element.dataset.label]);
  agentDraft.placeholder = strings.describe;
  for (const [key, button] of Object.entries({ ...buttons, clear: $("clear-selection"), closeInspect: $("close-inspector") })) {
    button.title = strings[key];
    button.setAttribute("aria-label", strings[key]);
  }
  updateControls();
  renderStatus();
  renderInspector();
  renderAgent();
  renderHover();
}

function codedError(code, message = "") {
  return Object.assign(new Error(message), { code });
}

function read(path, encoding, signal) {
  signal.throwIfAborted();
  const requestId = `world-${++requestSequence}`;
  return new Promise((resolve, reject) => {
    const settle = (reply) => {
      clearTimeout(timer);
      reads.delete(requestId);
      signal.removeEventListener("abort", onAbort);
      if (reply instanceof Error || reply instanceof DOMException) reject(reply);
      else resolve(reply);
    };
    const onAbort = () => settle(signal.reason);
    const timer = setTimeout(() => settle(codedError("READ_FAILED")), 30000);
    signal.addEventListener("abort", onAbort, { once: true });
    reads.set(requestId, settle);
    window.parent.postMessage({ type: "editor:readFile", requestId, path, encoding }, "*");
  });
}

function decodeMap(bytes, signal) {
  return new Promise((resolve, reject) => {
    if (!(bytes instanceof ArrayBuffer) || typeof globalThis.WORLD_WORKER_SOURCE !== "string") {
      reject(codedError("DECODE_FAILED"));
      return;
    }
    const url = URL.createObjectURL(new Blob([globalThis.WORLD_WORKER_SOURCE], { type: "text/javascript" }));
    let worker;
    let opening = true;
    const onAbort = () => {
      worker?.terminate();
      if (decoder === worker) decoder = undefined;
      if (opening) reject(signal.reason);
    };
    const onFailure = (detail) => {
      if (signal.aborted) return;
      if (opening) reject(codedError("DECODE_FAILED", detail));
      else {
        loader?.abort();
        clearMap();
        setState("decode", detail, true);
      }
    };
    try {
      worker = new Worker(url);
      decoder = worker;
      signal.addEventListener("abort", onAbort, { once: true });
      worker.onmessage = ({ data }) => {
        if (signal.aborted) return;
        if (data?.type === "inspect") {
          if (!opening) receiveInspection(data);
        } else if (opening) {
          if (typeof data?.error === "string") onFailure(data.error.slice(0, 240));
          else {
            opening = false;
            resolve(data);
          }
        }
      };
      worker.onerror = () => onFailure("");
      worker.onmessageerror = () => onFailure("");
      worker.postMessage({ bytes }, [bytes]);
    } catch {
      onFailure("");
    } finally {
      URL.revokeObjectURL(url);
    }
  });
}

function validMap(map) {
  return Number.isSafeInteger(map?.width) && map.width > 0 && Number.isSafeInteger(map.height) && map.height > 0
    && Number.isSafeInteger(map.spawn?.x) && map.spawn.x >= 0 && map.spawn.x < map.width
    && Number.isSafeInteger(map.spawn?.y) && map.spawn.y >= 0 && map.spawn.y < map.height
    && map.pixels instanceof ArrayBuffer && map.pixels.byteLength === map.width * map.height * 4;
}

async function loadMap() {
  loader?.abort();
  loader = new AbortController();
  const { signal } = loader;
  clearMap();
  setState("loading");
  try {
    const file = await read(undefined, undefined, signal);
    let manifest;
    try {
      if (file.encoding === "utf8") manifest = JSON.parse(file.data);
    } catch {
      throw codedError("MANIFEST_INVALID");
    }
    if (manifest?.version !== 1 || manifest.working?.wld !== "working/world.wld") throw codedError("MANIFEST_INVALID");

    const bytes = await globalThis.readWorldBytes((path, encoding) => read(path, encoding, signal));
    signal.throwIfAborted();
    setState("decoding");
    const map = await decodeMap(bytes, signal);
    if (!validMap(map)) throw codedError("DECODE_FAILED");
    if (manifest.width !== map.width || manifest.height !== map.height ||
        String(manifest.seed) !== map.seed) throw codedError("VIEW_CACHE_INVALID");
    const pixels = new ImageData(new Uint8ClampedArray(map.pixels), map.width, map.height);
    const bitmap = await createImageBitmap(pixels);
    if (signal.aborted) {
      bitmap.close();
      return;
    }
    artwork = bitmap;
    chests = Array.isArray(map.chests) ? map.chests : [];
    const { width, height } = canvas.getBoundingClientRect();
    const name = (typeof map.name === "string" && map.name.trim()) || (typeof manifest.name === "string" && manifest.name.trim());
    view = openView({ width: map.width, height: map.height, spawn: map.spawn, name }, Math.max(1, width), Math.max(1, height));
    canvas.setAttribute("data-ready", "");
    setState(null);
    update();
  } catch (error) {
    if (signal.aborted) return;
    loader.abort();
    const key = {
      MANIFEST_INVALID: "manifest", TOO_LARGE: "large", DECODE_FAILED: "decode",
      VIEW_CACHE_MISSING: "cacheMissing", VIEW_CACHE_INVALID: "cacheInvalid",
    }[error.code] ?? "read";
    const detail = key === "decode" ? error.message.slice(0, 240) : "";
    setState(key, detail, true);
  }
}

window.addEventListener("message", ({ data, source }) => {
  if (source !== window.parent || !data || typeof data !== "object") return;
  if (agent.receive(data)) return;
  switch (data.type) {
    case "editor:init":
      writable = data.writable === true;
      worldPath = typeof data.file?.path === "string" ? data.file.path : "";
      applyPreferences(data);
      if (initialized) break;
      if (data.apiVersion !== 1 || !context) {
        setState("api", "", true);
        break;
      }
      initialized = true;
      void loadMap();
      break;
    case "editor:theme":
      applyPreferences(data);
      break;
    case "editor:fileChanged":
      if (initialized) void loadMap();
      break;
    case "editor:fileContent":
      if (typeof data.data === "string" && typeof data.encoding === "string") reads.get(data.requestId)?.(data);
      break;
    case "editor:error":
      reads.get(data.requestId)?.(codedError(data.code));
      break;
  }
});

function clearMap() {
  artwork?.close();
  artwork = undefined;
  view = undefined;
  chests = [];
  hover = undefined;
  hoverTile = undefined;
  hoverResult = undefined;
  hoverRequest = undefined;
  inspector = undefined;
  selecting = undefined;
  selection = undefined;
  pointers.clear();
  canvas.removeAttribute("data-ready");
  canvas.removeAttribute("data-dragging");
  renderInspector();
  renderAgent();
  update();
}

function coordinates({ x, y }) {
  return `X ${x}   Y ${y}`;
}

function boundsLabel(bounds) {
  return `${bounds.width} × ${bounds.height} · ${coordinates(bounds)}`;
}

function sameTile(a, b) {
  return a === b || (a != null && b != null && a.x === b.x && a.y === b.y);
}

function terrainLabel(names, id) {
  return (language === "en-US" ? names?.[0] : names?.[1] || names?.[0]) || `#${id}`;
}

function tileFields(tile) {
  const liquid = ["none", "water", "lava", "honey", "shimmer"][tile.liquidType];
  return [
    [strings.block, tile.active ? terrainLabel(tile.tileName, tile.type) : strings.none],
    [strings.wall, tile.wall ? terrainLabel(tile.wallName, tile.wall) : strings.none],
    [strings.liquid, tile.liquid ? strings[liquid] ?? `#${tile.liquidType}` : strings.none],
  ];
}

function renderHover() {
  const node = $("tile-hover");
  const tile = hoverResult?.tile;
  node.hidden = !tile;
  const label = tile ? tileFields(tile).map(([key, value]) => `${key} ${value}`).join(" · ") : "";
  node.textContent = label;
  node.title = label;
}

function sendInspection(target) {
  const request = { id: ++requestSequence, target };
  decoder.postMessage({ type: "inspect", id: request.id, x: target.x, y: target.y });
  return request;
}

function requestHover() {
  if (decoder && hoverTile && !hoverRequest && !sameTile(hoverTile, hoverResult)) {
    hoverRequest = sendInspection(hoverTile);
  }
}

function receiveInspection(data) {
  if (data.id === hoverRequest?.id) {
    hoverRequest = undefined;
    if (sameTile(data, hoverTile)) {
      hoverResult = data;
      renderHover();
    }
    requestHover();
  } else if (data.id === inspector?.request.id) {
    inspector.result = data;
    renderInspector();
    if (data.chest && !selecting && selection === inspector.selectionAtClick) {
      const { x, y, width, height } = data.chest;
      selectArea({ x, y, width, height });
    }
  }
}

function inspectAt(point) {
  const target = chestAt(view, chests, point.x, point.y) ?? tileAt(view, point.x, point.y);
  if (!target || !decoder) return;
  inspector = { request: sendInspection(target), selectionAtClick: selection };
  renderInspector();
}

function updateDetails() {
  $("details").hidden = !inspector && !selection;
}

function renderInspector() {
  const items = $("chest-items");
  const fields = $("inspect-fields");
  const message = $("inspect-status");
  $("inspector").hidden = !inspector;
  updateDetails();
  if (!inspector) return;

  const { request, result } = inspector;
  const chest = result?.chest;
  const container = chest?.tileType === 88 ? strings.dresser : strings.chest;
  const type = chest ? chest.name || container : strings.tile;
  $("inspect-title").textContent = `${type} · ${coordinates(chest ?? request.target)}`;
  fields.replaceChildren();
  if (result?.tile) {
    for (const [name, value] of tileFields(result.tile)) {
      const term = document.createElement("dt");
      const definition = document.createElement("dd");
      term.textContent = name;
      definition.textContent = value;
      fields.append(term, definition);
    }
  }

  items.replaceChildren();
  items.hidden = !chest?.items.length;
  if (chest?.items.length) {
    for (const item of chest.items) {
      const row = document.createElement("li");
      const name = document.createElement("span");
      const quantity = document.createElement("span");
      name.textContent = (language === "en-US" ? item.nameEn : item.nameZh || item.nameEn) || `#${item.id}`;
      quantity.textContent = `×${item.quantity}`;
      row.append(name, quantity);
      items.append(row);
    }
  }

  const notice = !result ? strings.inspecting : result.error ? strings.inspectFailed : chest && !chest.items.length ? strings.emptyChest : "";
  message.textContent = notice;
  message.hidden = !notice;
  message.toggleAttribute("data-error", Boolean(result?.error));
}

function renderAgent() {
  const preview = $("selection-preview");
  preview.hidden = !selecting;
  preview.textContent = selecting ? boundsLabel(selectionBounds(selecting.start, selecting.end)) : "";
  $("agent-form").hidden = !selection;
  updateDetails();
  const summary = $("selection-summary");
  summary.textContent = selection ? boundsLabel(selection) : "";
  const pending = agentState.status === "pending";
  agentDraft.disabled = !writable;
  $("send-to-agent").disabled = !selection || !writable || pending || !agentDraft.value.trim();
  const message = $("agent-status");
  const error = agentState.status === "error";
  const notice = !writable ? strings.unavailable : pending ? strings.sending : error ? strings[agentState.code] ?? strings.sendFailed
    : agentState.status === "sent" ? strings.sent : "";
  message.textContent = notice;
  message.hidden = !notice;
  message.toggleAttribute("data-error", writable && error);
}

function updateCoordinates() {
  const tile = view && hover && hover.x >= 0 && hover.y >= 0 && hover.x < view.screenWidth && hover.y < view.screenHeight
    ? tileAt(view, hover.x, hover.y)
    : null;
  if (!sameTile(tile, hoverTile)) {
    hoverTile = tile;
    hoverResult = undefined;
    renderHover();
    requestHover();
  }
  $("coordinates").textContent = coordinates(tile ?? { x: "—", y: "—" });
}

function updateControls() {
  const name = view?.world.name || strings.map;
  $("world-name").textContent = name;
  $("world-name").title = name;
  $("dimensions").textContent = view ? `${view.world.width} × ${view.world.height}` : "";
  $("zoom").textContent = view ? percent.format(view.scale) : "—";
  buttons.zoomIn.disabled = !view || view.scale >= MAX_SCALE;
  buttons.zoomOut.disabled = !view || view.scale <= fitScale(view);
  buttons.spawn.disabled = buttons.fit.disabled = !view;
  buttons.panMode.disabled = buttons.selectMode.disabled = !view;
  buttons.reload.disabled = !initialized;
  $("jump").disabled = jumpX.disabled = jumpY.disabled = !view;
  if (view) {
    jumpX.max = view.world.width - 1;
    jumpY.max = view.world.height - 1;
  }
}

function update() {
  updateControls();
  updateCoordinates();
  if (!animation) animation = requestAnimationFrame(draw);
}

function draw() {
  animation = 0;
  if (!context) return;
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, canvas.width, canvas.height);
  if (!view || !artwork) return;
  const dpr = window.devicePixelRatio || 1;
  const width = Math.max(1, Math.round(view.screenWidth * dpr));
  const height = Math.max(1, Math.round(view.screenHeight * dpr));
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  context.setTransform(width / view.screenWidth, 0, 0, height / view.screenHeight, 0, 0);
  context.imageSmoothingEnabled = false;
  const origin = mapPoint(view, 0, 0);
  context.drawImage(artwork, origin.x, origin.y, artwork.width * view.scale, artwork.height * view.scale);

  const bounds = selecting ? selectionBounds(selecting.start, selecting.end) : selection;
  if (bounds) {
    const start = mapPoint(view, bounds.x, bounds.y);
    context.fillStyle = "#8decbe4d";
    context.strokeStyle = "#151f1a";
    context.lineWidth = 3;
    context.fillRect(start.x, start.y, bounds.width * view.scale, bounds.height * view.scale);
    context.strokeRect(start.x, start.y, bounds.width * view.scale, bounds.height * view.scale);
    context.strokeStyle = "#aff3cf";
    context.lineWidth = 1.5;
    context.strokeRect(start.x, start.y, bounds.width * view.scale, bounds.height * view.scale);
  }

  for (const chest of chests) {
    const marker = chestMarker(view, chest);
    if (!marker) break;
    const { x, y, radius } = marker;
    if (x + radius < 0 || y + radius < 0 || x - radius > view.screenWidth || y - radius > view.screenHeight) continue;
    context.fillStyle = "#8de8ea";
    context.strokeStyle = "#142c2e";
    context.lineWidth = 1.5;
    context.fillRect(x - radius + 1, y - radius + 1, 2 * radius - 2, 2 * radius - 2);
    context.strokeRect(x - radius + 1, y - radius + 1, 2 * radius - 2, 2 * radius - 2);
  }

  const { x, y } = mapPoint(view, view.world.spawn.x + 0.5, view.world.spawn.y + 0.5);
  const radius = 7;
  context.beginPath();
  context.moveTo(x, y - radius);
  context.lineTo(x + radius, y);
  context.lineTo(x, y + radius);
  context.lineTo(x - radius, y);
  context.closePath();
  context.fillStyle = "#ffc968";
  context.strokeStyle = "#272018";
  context.lineWidth = 2;
  context.stroke();
  context.fill();
}

function measure() {
  if (!view) return;
  const { width, height } = canvas.getBoundingClientRect();
  if (width > 0 && height > 0) {
    view = resize(view, width, height);
    update();
  }
}

new ResizeObserver(measure).observe(canvas);
window.addEventListener("resize", measure);
window.addEventListener("pagehide", () => {
  loader?.abort();
  clearMap();
});
window.addEventListener("pageshow", (event) => {
  if (event.persisted && initialized) void loadMap();
});

function adjust(change) {
  if (!view) return;
  view = change(view);
  update();
}

function zoomCenter(factor) {
  adjust((current) => zoomAt(current, current.screenWidth / 2, current.screenHeight / 2, factor));
}

buttons.zoomIn.addEventListener("click", () => zoomCenter(ZOOM_STEP));
buttons.zoomOut.addEventListener("click", () => zoomCenter(1 / ZOOM_STEP));
buttons.spawn.addEventListener("click", () => adjust(centerSpawn));
buttons.fit.addEventListener("click", () => adjust(fitWorld));
buttons.reload.addEventListener("click", () => void loadMap());

function setMode(next) {
  mode = next;
  pointers.clear();
  selecting = undefined;
  canvas.removeAttribute("data-dragging");
  canvas.toggleAttribute("data-selecting", mode === "select");
  buttons.panMode.setAttribute("aria-pressed", String(mode === "pan"));
  buttons.selectMode.setAttribute("aria-pressed", String(mode === "select"));
  renderAgent();
  update();
}

function clearSelection() {
  selection = undefined;
  selecting = undefined;
  renderAgent();
  update();
}

function selectArea(bounds) {
  selection = bounds;
  selecting = undefined;
  if (agentState.status !== "pending") agentState = { status: "idle" };
  renderAgent();
  update();
}

buttons.panMode.addEventListener("click", () => setMode("pan"));
buttons.selectMode.addEventListener("click", () => setMode("select"));
$("clear-selection").addEventListener("click", () => {
  clearSelection();
  canvas.focus({ preventScroll: true });
});
$("close-inspector").addEventListener("click", () => {
  inspector = undefined;
  renderInspector();
  canvas.focus({ preventScroll: true });
});
function jumpToTile() {
  if (!view || !jumpX.reportValidity() || !jumpY.reportValidity()) return;
  adjust((current) => centerTile(current, { x: jumpX.valueAsNumber, y: jumpY.valueAsNumber }));
  canvas.focus({ preventScroll: true });
}
$("jump").addEventListener("click", jumpToTile);
$("jump-form").addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || event.isComposing || (event.target !== jumpX && event.target !== jumpY)) return;
  event.preventDefault();
  jumpToTile();
});
agentDraft.addEventListener("input", () => {
  if (agentState.status === "sent" || agentState.status === "error") agentState = { status: "idle" };
  renderAgent();
});
function sendToAgent() {
  if (!writable || !selection || !agentDraft.value.trim()) return;
  agent.send({ draft: agentDraft.value, selection, worldPath });
}
$("send-to-agent").addEventListener("click", sendToAgent);
agentDraft.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || event.isComposing || (!event.ctrlKey && !event.metaKey)) return;
  event.preventDefault();
  sendToAgent();
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || (!selection && !selecting)) return;
  event.preventDefault();
  clearSelection();
});

function pointerPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

canvas.addEventListener("wheel", (event) => {
  if (!view) return;
  event.preventDefault();
  if (selecting) return;
  const point = pointerPoint(event);
  const unit = [1, 16, view.screenHeight][event.deltaMode] ?? 1;
  const delta = Math.max(-150, Math.min(150, event.deltaY * unit));
  const factor = Math.exp(-delta * 0.003);
  hover = point;
  adjust((current) => zoomAt(current, point.x, point.y, factor));
}, { passive: false });

canvas.addEventListener("pointerdown", (event) => {
  if (!view || event.button !== 0) return;
  const point = pointerPoint(event);
  if (mode === "select") {
    if (selecting) return;
    const start = tileAt(view, point.x, point.y);
    if (!start) return;
    selecting = { id: event.pointerId, start, end: start };
    renderAgent();
    update();
  } else {
    if (pointers.size >= 2) return;
    const multi = pointers.size > 0;
    pointers.set(event.pointerId, { point, moved: multi });
    if (multi) for (const pointer of pointers.values()) pointer.moved = true;
  }
  if (event.pointerType !== "touch") canvas.focus({ preventScroll: true });
  canvas.setPointerCapture(event.pointerId);
});

canvas.addEventListener("pointermove", (event) => {
  if (!view) return;
  const point = pointerPoint(event);
  hover = event.pointerType === "touch" ? undefined : point;
  if (selecting?.id === event.pointerId) {
    selecting.end = tileAt(view, point.x, point.y, { clampToWorld: true });
    renderAgent();
    update();
    return;
  }
  const pointer = pointers.get(event.pointerId);
  if (!pointer) {
    updateCoordinates();
    return;
  }
  const previous = pointer.point;
  const dx = point.x - previous.x;
  const dy = point.y - previous.y;
  if (!pointer.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) {
    updateCoordinates();
    return;
  }
  pointer.moved = true;
  pointer.point = point;
  canvas.setAttribute("data-dragging", "");
  if (pointers.size === 1) {
    adjust((current) => pan(current, dx, dy));
    return;
  }
  const other = [...pointers].find(([id]) => id !== event.pointerId)[1].point;
  const oldDistance = Math.hypot(previous.x - other.x, previous.y - other.y);
  const distance = Math.hypot(point.x - other.x, point.y - other.y);
  const oldCenterX = (previous.x + other.x) / 2;
  const oldCenterY = (previous.y + other.y) / 2;
  const factor = oldDistance > 0 ? distance / oldDistance : 1;
  adjust((current) => pan(zoomAt(current, oldCenterX, oldCenterY, factor), dx / 2, dy / 2));
});

function endPointer(event) {
  const point = pointerPoint(event);
  if (selecting?.id === event.pointerId) {
    if (event.type === "pointerup") {
      const end = tileAt(view, point.x, point.y, { clampToWorld: true });
      selectArea(selectionBounds(selecting.start, end));
    } else {
      selecting = undefined;
      renderAgent();
      update();
    }
  }
  const pointer = pointers.get(event.pointerId);
  pointers.delete(event.pointerId);
  if (!pointers.size) canvas.removeAttribute("data-dragging");
  if (pointer && !pointer.moved && event.type === "pointerup" &&
      Math.hypot(point.x - pointer.point.x, point.y - pointer.point.y) < DRAG_THRESHOLD) inspectAt(point);
}

canvas.addEventListener("pointerup", endPointer);
canvas.addEventListener("pointercancel", endPointer);
canvas.addEventListener("lostpointercapture", endPointer);
canvas.addEventListener("pointerleave", () => {
  hover = undefined;
  updateCoordinates();
});

canvas.addEventListener("keydown", (event) => {
  if (!view || event.ctrlKey || event.metaKey || event.altKey) return;
  const step = event.shiftKey ? 120 : 40;
  const move = {
    ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step],
  }[event.key];
  if (move) adjust((current) => pan(current, ...move));
  else if (event.key === "+" || event.key === "=") zoomCenter(ZOOM_STEP);
  else if (event.key === "-") zoomCenter(1 / ZOOM_STEP);
  else if (event.key === "Home") adjust(centerSpawn);
  else if (event.key.toLowerCase() === "f") adjust(fitWorld);
  else return;
  event.preventDefault();
});

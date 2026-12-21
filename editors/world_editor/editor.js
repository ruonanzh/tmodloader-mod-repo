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

const { openView, fitWorld, fitScale, centerSpawn, resize, pan, zoomAt, tileAt, mapPoint, MAX_SCALE } = globalThis.WorldViewport;
const $ = (id) => document.getElementById(id);
const canvas = $("map");
const context = canvas.getContext("2d");
const buttons = { zoomIn: $("zoom-in"), zoomOut: $("zoom-out"), spawn: $("spawn"), fit: $("fit"), reload: $("reload") };
const reads = new Map();
const pointers = new Map();
const ZOOM_STEP = Math.SQRT2;

let language = "en-US";
let strings = copy[language];
let percent = percentFormatter();
let initialized = false;
let status = { key: "loading" };
let loader;
let requestSequence = 0;
let artwork;
let view;
let hover;
let animation = 0;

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
  strings = copy[language];
  percent = percentFormatter();
  document.documentElement.lang = language;
  document.title = strings.title;
  $("toolbar").setAttribute("aria-label", strings.toolbar);
  $("zoom-controls").setAttribute("aria-label", strings.zoom);
  canvas.setAttribute("aria-label", strings.map);
  $("map-help").textContent = strings.help;
  $("coordinates").title = strings.coordinates;
  $("spawn-label").textContent = strings.spawnLabel;
  $("scope-note").textContent = strings.scope;
  $("scope-note").title = strings.scopeDetail;
  for (const [key, button] of Object.entries(buttons)) {
    button.title = strings[key];
    button.setAttribute("aria-label", strings[key]);
  }
  updateControls();
  renderStatus();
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
    const finish = (error, result) => {
      worker?.terminate();
      URL.revokeObjectURL(url);
      signal.removeEventListener("abort", onAbort);
      if (error) reject(error);
      else resolve(result);
    };
    const onAbort = () => finish(signal.reason);
    try {
      worker = new Worker(url);
      signal.addEventListener("abort", onAbort, { once: true });
      worker.onmessage = ({ data }) => {
        if (typeof data?.error === "string") finish(codedError("DECODE_FAILED", data.error));
        else finish(null, data);
      };
      worker.onerror = () => finish(codedError("DECODE_FAILED"));
      worker.onmessageerror = () => finish(codedError("DECODE_FAILED"));
      worker.postMessage({ bytes }, [bytes]);
    } catch {
      finish(codedError("DECODE_FAILED"));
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
    const { width, height } = canvas.getBoundingClientRect();
    const name = (typeof map.name === "string" && map.name.trim()) || (typeof manifest.name === "string" && manifest.name.trim());
    view = openView({ width: map.width, height: map.height, spawn: map.spawn, name }, Math.max(1, width), Math.max(1, height));
    canvas.setAttribute("data-ready", "");
    setState(null);
    update();
  } catch (error) {
    if (signal.aborted) return;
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
  switch (data.type) {
    case "editor:init":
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
  hover = undefined;
  pointers.clear();
  canvas.removeAttribute("data-ready");
  canvas.removeAttribute("data-dragging");
  update();
}

function updateCoordinates() {
  const tile = view && hover && hover.x >= 0 && hover.y >= 0 && hover.x < view.screenWidth && hover.y < view.screenHeight
    ? tileAt(view, hover.x, hover.y)
    : null;
  $("coordinates").textContent = `X ${tile?.x ?? "—"}   Y ${tile?.y ?? "—"}`;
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
  buttons.reload.disabled = !initialized;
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
  artwork?.close();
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

function pointerPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

canvas.addEventListener("wheel", (event) => {
  if (!view) return;
  event.preventDefault();
  const point = pointerPoint(event);
  const unit = [1, 16, view.screenHeight][event.deltaMode] ?? 1;
  const delta = Math.max(-150, Math.min(150, event.deltaY * unit));
  const factor = Math.exp(-delta * 0.003);
  hover = point;
  adjust((current) => zoomAt(current, point.x, point.y, factor));
}, { passive: false });

canvas.addEventListener("pointerdown", (event) => {
  if (!view || event.button !== 0 || pointers.size >= 2) return;
  if (event.pointerType !== "touch") canvas.focus({ preventScroll: true });
  canvas.setPointerCapture(event.pointerId);
  pointers.set(event.pointerId, pointerPoint(event));
  canvas.setAttribute("data-dragging", "");
});

canvas.addEventListener("pointermove", (event) => {
  if (!view) return;
  const point = pointerPoint(event);
  hover = event.pointerType === "touch" ? undefined : point;
  const previous = pointers.get(event.pointerId);
  if (!previous) {
    updateCoordinates();
    return;
  }
  pointers.set(event.pointerId, point);
  const dx = point.x - previous.x;
  const dy = point.y - previous.y;
  if (pointers.size === 1) {
    adjust((current) => pan(current, dx, dy));
    return;
  }
  const other = [...pointers].find(([id]) => id !== event.pointerId)[1];
  const oldDistance = Math.hypot(previous.x - other.x, previous.y - other.y);
  const distance = Math.hypot(point.x - other.x, point.y - other.y);
  const oldCenterX = (previous.x + other.x) / 2;
  const oldCenterY = (previous.y + other.y) / 2;
  const factor = oldDistance > 0 ? distance / oldDistance : 1;
  adjust((current) => pan(zoomAt(current, oldCenterX, oldCenterY, factor), dx / 2, dy / 2));
});

function endPointer(event) {
  pointers.delete(event.pointerId);
  if (!pointers.size) canvas.removeAttribute("data-dragging");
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

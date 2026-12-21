import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createContext, runInContext } from "node:vm";
import "../editors/world_editor/viewport.js";

const {
  openView, fitWorld, centerSpawn, centerTile, resize, pan, zoomAt, tileAt, mapPoint,
  selectionBounds, chestMarker, chestAt,
} = globalThis.WorldViewport;
const world = { width: 4200, height: 1200, spawn: { x: 2000, y: 340 } };
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.000001, `${actual} differs from ${expected}`);

test("opens centered on the spawn tile at a readable scale", () => {
  const view = openView(world, 320, 550);
  assert.equal(view.scale, 2);
  assert.deepEqual(tileAt(view, 160, 275), world.spawn);
  assert.deepEqual(mapPoint(view, 2000.5, 340.5), { x: 160, y: 275 });
});

test("fit contains the map, persists through a resize, and can recenter on spawn", () => {
  for (const [width, height] of [[320, 550], [1280, 640], [720, 130]]) {
    const fit = resize(fitWorld(openView(world, 320, 550)), width, height);
    const start = mapPoint(fit, 0, 0);
    const end = mapPoint(fit, world.width, world.height);
    assert.ok(start.x >= 0 && start.y >= 0 && end.x <= width && end.y <= height);
    near(start.x + end.x, width);
    near(start.y + end.y, height);
    const spawn = centerSpawn(fit);
    assert.equal(spawn.scale, 2);
    assert.deepEqual(tileAt(spawn, width / 2, height / 2), world.spawn);
  }
});

test("zoom preserves the map point under the cursor and limits scale", () => {
  const original = openView(world, 960, 640);
  const cursor = { x: 333, y: 520 };
  const tile = tileAt(original, cursor.x, cursor.y);
  const closer = zoomAt(original, cursor.x, cursor.y, 1.41);
  assert.deepEqual(tileAt(closer, cursor.x, cursor.y), tile);
  near(closer.scale, original.scale * 1.41);
  const restored = zoomAt(closer, cursor.x, cursor.y, 1 / 1.41);
  near(restored.centerX, original.centerX);
  near(restored.centerY, original.centerY);
  assert.equal(zoomAt(original, 480, 320, 100).scale, 16);
  assert.equal(zoomAt(original, 480, 320, 0.00001).scale, fitWorld(original).scale);
});

test("panning moves visible tiles, clamps to world edges, and stays stable after resizing", () => {
  const original = openView(world, 320, 550);
  const shifted = pan(original, -17, 200);
  assert.deepEqual(tileAt(shifted, 160, 275), { x: world.spawn.x + 9, y: world.spawn.y - 100 });
  const resized = resize(shifted, 640, 400);
  assert.deepEqual(tileAt(resized, 320, 200), tileAt(shifted, 160, 275));
  const edge = pan(shifted, Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER);
  assert.deepEqual(tileAt(edge, 160, 275), { x: 0, y: 0 });
  assert.equal(tileAt(edge, 159, 275), null);
  assert.equal(tileAt(edge, 160, 274), null);
});

test("resize clamps a custom zoom to the new fit limit", () => {
  const small = pan(fitWorld(openView(world, 320, 550)), 1, 0);
  const large = resize(small, 1280, 880);
  assert.equal(large.scale, fitWorld(large).scale);
  near(small.centerX, large.centerX);
});

test("edge tiles use half-open bounds and spawn at a corner is still centered", () => {
  const view = openView({ ...world, spawn: { x: 0, y: 0 } }, 320, 550);
  assert.deepEqual(mapPoint(view, 0.5, 0.5), { x: 160, y: 275 });
  const topLeft = mapPoint(view, 0, 0);
  const bottomRight = mapPoint(view, world.width, world.height);
  assert.deepEqual(tileAt(view, topLeft.x, topLeft.y), { x: 0, y: 0 });
  assert.deepEqual(tileAt(view, bottomRight.x - 1, bottomRight.y - 1), { x: world.width - 1, y: world.height - 1 });
  assert.equal(tileAt(view, bottomRight.x, bottomRight.y), null);
});

test("selection bounds include both endpoint tiles and are independent of drag direction", () => {
  const start = { x: 72, y: 41 };
  const end = { x: 68, y: 44 };
  const rectangle = { x: 68, y: 41, width: 5, height: 4 };
  assert.deepEqual(selectionBounds(start, end), rectangle);
  assert.deepEqual(selectionBounds(end, start), rectangle);
  assert.deepEqual(selectionBounds(start, start), { ...start, width: 1, height: 1 });
});

test("selection drags can clamp an endpoint to the world edge", () => {
  const view = fitWorld(openView(world, 320, 550));
  assert.equal(tileAt(view, -20, 900), null);
  assert.deepEqual(tileAt(view, -20, 900, { clampToWorld: true }), { x: 0, y: world.height - 1 });
  assert.deepEqual(tileAt(view, 990, -30, { clampToWorld: true }), { x: world.width - 1, y: 0 });
});

test("jump centers a bounded tile at readable zoom and resets fit", () => {
  const fit = fitWorld(openView(world, 320, 550));
  const target = { x: 4199, y: 0 };
  const view = centerTile(fit, target);
  assert.deepEqual(tileAt(view, 160, 275), target);
  assert.equal(view.scale, 2);
  assert.equal(view.fitted, false);
  assert.equal(centerTile(view, { x: 4200, y: 0 }), view);
  assert.equal(centerTile(view, { x: 0.5, y: 0 }), view);
  const closer = zoomAt(view, 160, 275, 2);
  assert.equal(centerTile(closer, { x: 0, y: 0 }).scale, closer.scale);
});

test("chest hit testing matches visible markers and skips crowded overview markers", () => {
  const view = openView(world, 320, 550);
  const chests = [{ x: 1991, y: 344, width: 3, height: 2 }, { x: 1994, y: 344, width: 2, height: 2 }];
  const first = chestMarker(view, chests[0]);
  const second = chestMarker(view, chests[1]);
  assert.deepEqual({ x: first.x, y: first.y }, mapPoint(view, 1992.5, 345));
  assert.equal(chestAt(view, chests, first.x + 1, first.y), chests[0]);
  assert.equal(chestAt(view, chests, second.x, second.y), chests[1]);
  assert.equal(chestAt(view, chests, 160, 275), null);
  assert.equal(chestMarker(fitWorld(view), chests[0]), null);
});

const editorSource = (file) => readFileSync(new URL(`../editors/world_editor/${file}`, import.meta.url), "utf8");

test("jump and agent actions can run in a sandbox without allow-forms", () => {
  const html = editorSource("index.html");
  assert.doesNotMatch(html, /<form\b/i);
  assert.match(html, /<button type="button" id="jump"/);
  assert.match(html, /<button type="button" id="send-to-agent"/);
});

function editorContext() {
  const elements = new Map();
  const element = () => ({
    getContext: () => null,
    addEventListener() {},
    toggleAttribute() {},
    replaceChildren() {},
    append() {},
  });
  const context = createContext({
    document: {
      getElementById(id) {
        if (!elements.has(id)) elements.set(id, element());
        return elements.get(id);
      },
      addEventListener() {},
      createElement: element,
    },
    window: { addEventListener() {} },
    WorldAgent: { create: () => ({}) },
    ResizeObserver: class { observe() {} },
    requestAnimationFrame: () => 1,
  });
  runInContext(editorSource("viewport.js"), context);
  runInContext(editorSource("editor.js"), context);
  return { context, elements };
}

test("terrain names refresh between English and both Chinese locales", () => {
  const { context } = editorContext();
  for (const locale of ["en-US", "zh-CN", "zh-TW", "en-US"]) {
    context.locale = locale;
    const label = runInContext(`
      language = locale;
      terrainLabel(["Living Wood", "\u751f\u547d\u6728"], 191)
    `, context);
    assert.equal(label, locale === "en-US" ? "Living Wood" : "\u751f\u547d\u6728");
    assert.equal(runInContext("terrainLabel(null, 700)", context), "#700");
  }
});

test("a chest inspection opens its inventory and selects the full footprint for the agent", () => {
  const { context, elements } = editorContext();
  runInContext(`
    view = openView({ width: 80, height: 60, spawn: { x: 30, y: 30 } }, 320, 550);
    const chest = { x: 21, y: 31, width: 3, height: 2, name: "", items: [{ id: 8, quantity: 3 }] };
    chests = [chest];
    let posted;
    decoder = { postMessage(data) { posted = data; } };
    inspectAt(chestMarker(view, chest));
    receiveInspection({ ...posted, chest, tile: { active: true, type: 88, wall: 0, liquid: 0 } });
  `, context);
  assert.equal(elements.get("inspector").hidden, false);
  assert.equal(elements.get("chest-items").hidden, false);
  assert.equal(elements.get("agent-form").hidden, false);
  assert.match(elements.get("selection-summary").textContent, /3 × 2 .*X 21 .*Y 31/);
});

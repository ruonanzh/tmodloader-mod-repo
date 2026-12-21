import assert from "node:assert/strict";
import test from "node:test";
import "../editors/world_editor/viewport.js";

const { openView, fitWorld, centerSpawn, resize, pan, zoomAt, tileAt, mapPoint } = globalThis.WorldViewport;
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

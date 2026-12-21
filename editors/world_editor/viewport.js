(() => {
  const SPAWN_SCALE = 2;
  const MAX_SCALE = 16;
  const FIT_MARGIN = 12;

  function clamp(value, min, max) {
    return Math.max(min, Math.min(value, max));
  }

  function fitScale(view) {
    return Math.min(
      MAX_SCALE,
      Math.max(1, view.screenWidth - 2 * FIT_MARGIN) / view.world.width,
      Math.max(1, view.screenHeight - 2 * FIT_MARGIN) / view.world.height,
    );
  }

  function center(view, centerX, centerY) {
    return {
      ...view,
      centerX: clamp(centerX, 0, view.world.width),
      centerY: clamp(centerY, 0, view.world.height),
    };
  }

  function openView(world, screenWidth, screenHeight) {
    return centerSpawn({ world, screenWidth, screenHeight, scale: SPAWN_SCALE });
  }

  function centerSpawn(view) {
    const { x, y } = view.world.spawn;
    return center({ ...view, scale: clamp(view.scale, Math.max(SPAWN_SCALE, fitScale(view)), MAX_SCALE), fitted: false }, x + 0.5, y + 0.5);
  }

  function fitWorld(view) {
    return center({ ...view, scale: fitScale(view), fitted: true }, view.world.width / 2, view.world.height / 2);
  }

  function resize(view, screenWidth, screenHeight) {
    const next = { ...view, screenWidth, screenHeight };
    if (next.fitted) return fitWorld(next);
    return { ...next, scale: Math.max(next.scale, fitScale(next)) };
  }

  function pan(view, dx, dy) {
    if (!dx && !dy) return view;
    return center({ ...view, fitted: false }, view.centerX - dx / view.scale, view.centerY - dy / view.scale);
  }

  function zoomAt(view, x, y, factor) {
    const scale = clamp(view.scale * factor, fitScale(view), MAX_SCALE);
    if (scale === view.scale) return view;
    const adjustment = 1 / view.scale - 1 / scale;
    return center(
      { ...view, scale, fitted: false },
      view.centerX + (x - view.screenWidth / 2) * adjustment,
      view.centerY + (y - view.screenHeight / 2) * adjustment,
    );
  }

  function mapPoint(view, x, y) {
    return {
      x: view.screenWidth / 2 + (x - view.centerX) * view.scale,
      y: view.screenHeight / 2 + (y - view.centerY) * view.scale,
    };
  }

  function tileAt(view, x, y) {
    const origin = mapPoint(view, 0, 0);
    const tileX = Math.floor((x - origin.x) / view.scale);
    const tileY = Math.floor((y - origin.y) / view.scale);
    if (tileX < 0 || tileY < 0 || tileX >= view.world.width || tileY >= view.world.height) return null;
    return { x: tileX, y: tileY };
  }

  globalThis.WorldViewport = { openView, centerSpawn, fitWorld, fitScale, resize, pan, zoomAt, mapPoint, tileAt, MAX_SCALE };
})();

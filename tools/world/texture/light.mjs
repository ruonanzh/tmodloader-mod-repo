// Approximate neutral daylight and a few common indoor lights. This grid is
// local to the preview; it never runs a game's lighting or Mod drawing hooks.
function emission(tile) {
  const { blockId, frameX = 0, frameY = 0 } = tile;
  switch (blockId) {
    case 4:
      return frameX < 66 ? [1.37, 1.07, 0.71] : null;
    case 33:
      return frameX === 0 ? [1.37, 1.07, 0.71] : null;
    case 42:
      return frameX === 0 && frameY % 36 > 0 ? [1.37, 1.07, 0.71] : null;
    case 34:
      return frameX % 108 === 18 && frameY % 54 === 18 ? [1.5, 1.31, 0.88] : null;
    case 405:
      return frameX % 108 === 18 && frameY % 36 === 18 ? [1.52, 0.64, 0.29] : null;
  }
}

export function shade(ctx, rect, zoom, tiles, cellAt, types) {
  // For large crops keep at most one lighting sample per output pixel.
  const step = Math.max(1, Math.ceil(1 / zoom)),
    pad = 16;
  const width = Math.ceil(rect.width / step) + pad * 2,
    height = Math.ceil(rect.height / step) + pad * 2;
  const plane = width * height;
  const grid = new Float32Array(plane * 3),
    fall = new Float32Array(plane);
  for (let x = 0; x < width; x++) {
    const tx = rect.x + (x - pad) * step;
    let sky = true;
    for (let y = 0; y < height; y++) {
      const i = y * width + x,
        ty = rect.y + (y - pad) * step;
      if (tx < 0 || ty < 0 || tx >= tiles.width || ty >= tiles.height) continue;
      const tile = cellAt(tx, ty),
        id = tile.blockId;
      const solid = types.solid[id] && !tile.actuated && id !== 54;
      if (solid) sky = false;
      fall[i] = solid ? 0.58 : tile.wallId ? 0.926 : 0.927;
      const rgb = emission(tile) ?? types.glow.get(id);
      if (rgb) {
        for (let c = 0; c < 3; c++) grid[i + c * plane] = rgb[c];
      } else if (sky && (!tile.wallId || tile.wallId === 21 || id === 54)) {
        grid[i] = grid[i + plane] = grid[i + plane * 2] = 1;
      }
    }
  }
  // Propagate in both directions. Diagonal light travels farther per step.
  for (let c = 0; c < 3; c++) {
    for (let sweep = 0; sweep < 2; sweep++)
      for (const dir of [1, -1]) {
        for (
          let i = dir === 1 ? width + 1 : plane - width - 2;
          i >= width + 1 && i < plane - width - 1;
          i += dir
        ) {
          if (i % width === 0 || i % width === width - 1) continue;
          const j = i + c * plane,
            a = fall[i];
          grid[j] = Math.max(
            grid[j],
            Math.max(grid[j - dir], grid[j - dir * width]) * a,
            Math.max(grid[j - dir * width - dir], grid[j - dir * width + dir]) * a ** 1.414,
          );
        }
      }
  }
  const pixels = ctx.rgba;
  // Interpolate the samples and keep a small amount of ambient light.
  for (let y = 0; y < ctx.height; y++) {
    const v = y / (zoom * step) + pad - 0.5,
      iy = Math.floor(v),
      dy = v - iy;
    for (let x = 0; x < ctx.width; x++) {
      const u = x / (zoom * step) + pad - 0.5,
        ix = Math.floor(u),
        dx = u - ix;
      for (let c = 0; c < 3; c++) {
        const j = iy * width + ix + plane * c,
          k = 4 * (y * ctx.width + x) + c;
        const l =
          (grid[j] * (1 - dx) + grid[j + 1] * dx) * (1 - dy) +
          (grid[j + width] * (1 - dx) + grid[j + width + 1] * dx) * dy;
        pixels[k] = Math.min(255, Math.round(pixels[k] * Math.min(1.14, 0.115 + 0.885 * l ** 1.22)));
      }
    }
  }
}

import { FileReader } from "../../../vendor/terraria-world-file/index.mjs";
import LAYERS from "../../../vendor/tedit-web/dbs/LAYERS.js";
import { renderRect } from "../../../vendor/tedit-web/rendering/worldRenderer.js";

const visible = {
  [LAYERS.BACKGROUND]: true,
  [LAYERS.WALLS]: true,
  [LAYERS.WALLPAINT]: true,
  [LAYERS.TILES]: true,
  [LAYERS.TILEPAINT]: true,
  [LAYERS.LIQUIDS]: true,
  [LAYERS.WIRES]: false,
};

self.addEventListener("message", async ({ data }) => {
  try {
    if (!(data?.bytes instanceof ArrayBuffer)) throw new Error("Expected world file bytes");
    const reader = await new FileReader().loadBuffer(data.bytes);
    const { header, worldTiles: { tiles } } = reader.parse();
    const { width, height } = tiles;
    const spawn = { x: header.spawnTileX, y: header.spawnTileY };
    if (spawn.x < 0 || spawn.x >= width || spawn.y < 0 || spawn.y >= height) {
      throw new RangeError("World spawn is out of bounds");
    }
    if (!Number.isFinite(header.worldSurface) || !Number.isFinite(header.rockLayer)) {
      throw new RangeError("Invalid world layer depth");
    }
    const pixels = renderRect({ header, tiles }, visible, { x: 0, y: 0, width, height });

    self.postMessage({ width, height, spawn, name: header.mapName, seed: header.seedText, pixels }, [pixels]);
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) });
  } finally {
    self.close();
  }
}, { once: true });

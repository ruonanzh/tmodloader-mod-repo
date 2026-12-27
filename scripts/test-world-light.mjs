import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { encodePng } from "../.pi/lib/art-png.ts";
import { renderTexture } from "../tools/world/texture/render.mjs";
import { shade } from "../tools/world/texture/light.mjs";

function room(t) {
  const root = mkdtempSync(join(tmpdir(), "light-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const project = join(root, "your_mods/test");
  const src = join(project, "src/Palace");
  mkdirSync(src, { recursive: true });
  const rgba = Buffer.alloc(72 * 54 * 4, 255);
  writeFileSync(join(src, "Lamp.png"), encodePng({ width: 72, height: 54, rgba }));
  const tiles = { width: 40, height: 8, index: (x, y) => x * 8 + y, getTile: () => ({ wallId: 1 }) };
  const wld = { header: { worldSurface: 6 }, worldTiles: { tiles }, tileEntities: { entities: [] } };
  return (body, fx = 0, fy = 0, dx = 0, fullBright = false) => {
    writeFileSync(
      join(src, "Palace.cs"),
      `
      class Other : ModTile {
        public override void ModifyLight(int i, int j, ref float r, ref float g, ref float b) { r = 0; g = 0; b = 1; }
      }
      class Lamp : PalaceFurniture {
        public override void SetStaticDefaults() { Main.tileLighted[Type] = true; }
        public override void ModifyLight(int i, int j, ref float r, ref float g, ref float b) {
          // } ignored
          ${body}
        }
      }`,
    );
    const raw = Buffer.alloc(tiles.width * tiles.height * 2 + 5);
    raw.set([1, 0, 0, fx, 0, fy, 0], tiles.index(10, 3) * 2);
    const twld = { tiles: { tileMap: [{ value: 1, name: "Lamp", mod: "Palace", framed: 1 }], tileData: raw } };
    const rect = { x: 10 + dx, y: 3, width: 1, height: 1 };
    const { image } = renderTexture(root, project, wld, twld, rect, 1600, fullBright);
    return [...image.rgba.subarray(4 * 136, 4 * 136 + 3)];
  };
}

test("mod light follows the lamp class and emits only at the selected frame", (t) => {
  const draw = room(t);
  const lamp = "if (Main.tile[i,j].TileFrameY == 0) { r = 1.42f; g = 1.16f; b = 0.32f; }";
  const dark = draw("");
  assert.ok(draw(lamp)[0] > dark[0] + 100);
  assert.deepEqual(draw(lamp, 0, 18), dark);
  assert.deepEqual(draw(lamp, 0, 36), dark);
  assert.deepEqual(draw(lamp, 0, 0, 0, true), draw("", 0, 0, 0, true));
  assert.deepEqual(draw("if (Main.dayTime) { r=1;g=1;b=1; }"), dark);
});

test("offscreen lamps and alternate frames use the same light rules without drawing a sprite", (t) => {
  const draw = room(t),
    dark = draw("", 0, 0, 6);
  const rgb = "r = 1f; g = 0.5f; b = 0.25f;";
  const condition = "var tile = Main.tile[i, j]; if (tile.TileFrameX % 54 == 18 && tile.TileFrameY == 0)";
  const on = draw(rgb, 0, 0, 6);
  assert.ok(on[0] > dark[0] && on[0] > on[1]);
  assert.deepEqual(draw(condition + " { " + rgb + " }", 18, 0, 6), on);
  assert.deepEqual(draw("Tile cell=Main.tile[i,j]; if(cell.TileFrameX == 0) { " + rgb + " }", 0, 0, 6), on);
  assert.deepEqual(draw("if (Main.tile[i,j].TileFrameX != 0) return; " + rgb, 0, 0, 6), on);
  assert.deepEqual(draw(condition + " { " + rgb + " }", 0, 0, 6), dark);
  assert.deepEqual(draw(condition + " { " + rgb + " }", 18, 18, 6), dark);
  assert.deepEqual(draw("if (Main.tile[i,j].TileFrameX != 0) return; " + rgb, 18, 0, 6), dark);
});

test("vanilla lamps switch off, solid blocks attenuate light and stained glass admits surface daylight", () => {
  function draw(source, obstacle = false, surface = 8) {
    const ctx = { width: 1, height: 1, rgba: Buffer.alloc(4, 180) };
    const tile = (x, y) => (y === 1 && x === 0 ? source : { wallId: 1, blockId: x === 2 && obstacle ? 1 : undefined });
    shade(
      ctx,
      { x: 4, y: 1, width: 1, height: 1 },
      1,
      { width: 9, height: 3 },
      tile,
      { solid: [false, true], glow: new Map() },
      surface,
    );
    return [...ctx.rgba.subarray(0, 3)];
  }
  const lamp = { wallId: 1, blockId: 93, frameX: 0, frameY: 0 };
  const off = draw({ ...lamp, frameX: 18 });
  assert.ok(draw(lamp)[0] > draw(lamp, true)[0]);
  assert.ok(draw(lamp, true)[0] > off[0]);
  for (const blockId of [4, 34, 42]) {
    assert.ok(draw({ wallId: 1, blockId, frameX: 0, frameY: 0 })[0] > off[0]);
    assert.deepEqual(draw({ wallId: 1, blockId, frameX: blockId === 34 ? 54 : blockId === 4 ? 66 : 18 }), off);
  }
  const fireplace = { wallId: 1, blockId: 405, frameX: 18, frameY: 18 };
  assert.ok(draw(fireplace)[0] > off[0]);
  assert.deepEqual(draw({ ...fireplace, frameX: 72 }), off);
  const glass = draw({ wallId: 90 });
  assert.ok(glass[2] > glass[0]);
  assert.deepEqual(draw({ wallId: 90 }, false, 0), off);
});

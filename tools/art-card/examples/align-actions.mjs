// From the workspace root: node tools/art-card/examples/align-actions.mjs fly.png cast.png boss.png
// Example measurements only. Adapt the frame counts, scale and offsets to your poses.
import { readFileSync, writeFileSync } from "node:fs";
import { decodePng, encodePng } from "../../../.pi/lib/art-png.ts";
import { newImage } from "../../../.pi/lib/static-art.ts";

const [fly, cast, output] = process.argv.slice(2);
const [width, height] = [224, 152];
const block = 2;
const actions = [
  { source: fly, frames: 8, scale: 1, offset: [26, 0] },
  { source: cast, frames: 8, scale: 0.86, offset: [-4, -6] },
];

const count = actions.reduce((sum, action) => sum + action.frames, 0);
const sheet = newImage(width, height * count);
let next = 0;
for (const { source, frames, scale, offset: [dx, dy] } of actions) {
  const image = decodePng(readFileSync(source));
  const frameHeight = image.height / frames;
  if (!Number.isInteger(frameHeight)) throw Error("Check the frame count for " + source);

  // Sample at the center of each logical pixel. Offsets apply after scaling.
  for (let frame = 0; frame < frames; frame++, next++) {
    for (let y = 0; y < height; y += block) {
      const sy = block * Math.floor((y + block / 2 - dy) / (scale * block));
      if (sy < 0 || sy >= frameHeight) continue;
      for (let x = 0; x < width; x += block) {
        const sx = block * Math.floor((x + block / 2 - dx) / (scale * block));
        if (sx < 0 || sx >= image.width) continue;
        const from = 4 * ((frame * frameHeight + sy) * image.width + sx);
        const color = image.rgba.subarray(from, from + 4);
        for (let row = 0; row < block; row++) {
          const start = 4 * ((next * height + y + row) * width + x);
          sheet.rgba.fill(color, start, start + 4 * block);
        }
      }
    }
  }
}
writeFileSync(output, encodePng(sheet), { flag: "wx" });

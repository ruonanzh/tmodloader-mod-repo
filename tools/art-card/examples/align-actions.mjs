// From the workspace root: node tools/art-card/examples/align-actions.mjs fly.png cast.png boss.png
// Example measurements only. Adapt the frame counts and offsets to your poses.
import { readFileSync, writeFileSync } from "node:fs";
import { decodePng, encodePng } from "../../../.pi/lib/art-png.ts";
import { newImage } from "../../../.pi/lib/static-art.ts";

const [fly, cast, output] = process.argv.slice(2);
const [width, height] = [224, 152];
const actions = [
  { source: fly, frames: 8, offset: [26, 0] },
  { source: cast, frames: 8, offset: [0, 0] },
];

const count = actions.reduce((sum, action) => sum + action.frames, 0);
const sheet = newImage(width, height * count);
let next = 0;
for (const { source, frames, offset: [dx, dy] } of actions) {
  const image = decodePng(readFileSync(source));
  const frameHeight = image.height / frames;
  if (!Number.isInteger(frameHeight)) throw Error("Check the frame count for " + source);

  // Copy complete pixels within each frame. Leave all other pixels transparent.
  const left = Math.max(0, -dx);
  const right = Math.min(image.width, width - dx);
  if (left >= right) throw Error("Check the horizontal offset for " + source);
  for (let frame = 0; frame < frames; frame++, next++) {
    for (let y = Math.max(0, -dy); y < Math.min(frameHeight, height - dy); y++) {
      const from = 4 * ((frame * frameHeight + y) * image.width + left);
      const to = 4 * ((next * height + y + dy) * width + left + dx);
      image.rgba.copy(sheet.rgba, to, from, from + 4 * (right - left));
    }
  }
}
writeFileSync(output, encodePng(sheet), { flag: "wx" });

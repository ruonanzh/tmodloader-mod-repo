// Example for tightly packed vertical mount sheets. Use the actual frame count.
import { readFileSync, writeFileSync } from "node:fs";
import { decodePng, encodePng } from "../../../.pi/lib/art-png.ts";

const [source, count, out] = process.argv.slice(2);
const frames = Number(count);
const { width, height, rgba } = decodePng(readFileSync(source));
if (!Number.isSafeInteger(frames) || frames < 1 || height % frames)
  throw Error("Use a frame count that divides the sheet height.");

const bytes = width * 4 * (height / frames);
const stride = bytes + 2 * width * 4;
const pixels = Buffer.alloc(stride * frames);
for (let i = 0; i < frames; i++)
  rgba.copy(pixels, i * stride, i * bytes, (i + 1) * bytes);

writeFileSync(out, encodePng({ width, height: height + 2 * frames, rgba: pixels }), { flag: "wx" });

// Use aligned vertical sheets with the same frame size and a 2 x 2 pixel grid.
// node tools/art-card/examples/combine-actions.mjs walk.png attack.png combined.png --frame-height 116
import { readFileSync, writeFileSync } from "node:fs";
import { decodePng, encodePng } from "../../../.pi/lib/art-png.ts";
import { trimAnimation } from "../../../.pi/lib/static-art.ts";

const args = process.argv.slice(2);
const trim = args.at(-2) === "--frame-height";
const frameHeight = trim ? Number(args.splice(-2)[1]) : undefined;
const out = args.pop();
const sheets = args.map(path => decodePng(readFileSync(path)));
const { width } = sheets[0];
if (sheets.some(sheet => sheet.width !== width))
  throw Error("Align the frame widths before combining the sheets.");

let frames = sheets;
if (trim) {
  if (!Number.isSafeInteger(frameHeight) || frameHeight <= 0 ||
      sheets.some(sheet => sheet.height % frameHeight))
    throw Error("The frame height must divide each sheet height.");
  const stride = width * frameHeight * 4;
  frames = trimAnimation(sheets.flatMap(sheet =>
    Array.from({ length: sheet.height / frameHeight }, (_, i) => ({
      width, height: frameHeight,
      rgba: sheet.rgba.subarray(i * stride, (i + 1) * stride),
    })),
  ));
}
writeFileSync(out, encodePng({
  width: frames[0].width,
  height: frames.reduce((sum, frame) => sum + frame.height, 0),
  rgba: Buffer.concat(frames.map(frame => frame.rgba)),
}), { flag: "wx" });

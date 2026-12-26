// Run from the workspace root with two aligned vertical sheets of equal frame size.
// node tools/art-card/examples/combine-actions.mjs walk.png attack.png combined.png
import { readFileSync, writeFileSync } from "node:fs";
import { decodePng, encodePng } from "../../../.pi/lib/art-png.ts";

const [walkPath, attackPath, out] = process.argv.slice(2);
const read = (path) => decodePng(readFileSync(path));
const walk = read(walkPath);
const attack = read(attackPath);
if (walk.width !== attack.width)
  throw Error("Align the frame widths before combining the sheets.");

writeFileSync(
  out,
  encodePng({
    width: walk.width,
    height: walk.height + attack.height,
    rgba: Buffer.concat([walk.rgba, attack.rgba]),
  }),
  { flag: "wx" },
);

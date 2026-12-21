// Remaining LabEdit tile rules measured in tModLoader 2026.10.3.1 after content setup.
const nonOrdinary = new Set([127]);
const fallingTiles = new Set([53, 112, 116, 123, 224, 234, 330, 331, 332, 333, 495]);
const anchorTop = new Set([10, 11, 34, 42, 81, 91, 95, 126, 227, 270, 271, 388, 389, 444, 454, 465, 531, 572, 581, 591, 592, 660]);
const sideAnchors = new Set([386, 387]);

export function makeEditRules(ordinaryCandidates, walls) {
  const ordinaryTiles = new Set(ordinaryCandidates.filter((id) => !nonOrdinary.has(id)));
  return { ordinaryTiles, fallingTiles, walls, anchorTop, anchorLeft: sideAnchors, anchorRight: sideAnchors };
}

export function renderTexture(
  workspace: string,
  project: string,
  wld: unknown,
  twld: unknown,
  rect: { x: number; y: number; width: number; height: number },
  maxEdge: number,
  fullBright?: boolean,
  terrain?: unknown,
): { image: import("../../../.pi/lib/art-png.ts").PngImage; missing: string[] };

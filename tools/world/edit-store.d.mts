import type { NativeEditOperation, validateWorldPair } from "./edit-native.ts";

type PairHashes = { wld: string; twld: string };
type WorldInput = {
  manifestPath: string;
  baseRevision?: string;
  tmlDir?: string;
  artifact?: string;
  mod?: boolean;
  signal?: AbortSignal;
};
export function readEditProject(manifestPath: string): {
  manifest: {
    version: 1;
    width: number;
    height: number;
    seed: string;
    working: { wld: string; twld: string };
    hashes: PairHashes;
    workingHashes?: PairHashes;
    lastEditorChangeId?: string;
    tmlVersion?: string;
    terrain?: unknown;
    target?: { name: string; version: string; artifactHash: string };
  };
  working: string;
  world: string;
  root: string;
  workspace: string;
  file: string;
  revision: string;
};

type SaveResult = Awaited<ReturnType<typeof validateWorldPair>> & {
  edit?: { tiles: number; walls: number; liquids: number };
  hashes: PairHashes;
  revision: string;
};

export function saveWorldEdits(
  input: WorldInput & {
    changeId: string;
    operations?: readonly NativeEditOperation[];
    onAccepted?: () => void;
  },
): Promise<SaveResult | undefined>;

export function readWorkingWorld(
  context: ReturnType<typeof readEditProject>,
  signal?: AbortSignal,
): Promise<{
  wld: {
    header: { worldSurface: number; rockLayer: number; spawnTileX: number; spawnTileY: number };
    worldTiles: { tiles: { width: number; height: number } };
  };
  twld: unknown;
}>;

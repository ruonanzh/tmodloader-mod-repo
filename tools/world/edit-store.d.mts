import type { NativeEditOperation, runNativeEdit } from "./edit-native.ts";

type PairHashes = { wld: string; twld: string };
type WorldInput = {
  manifestPath: string;
  baseRevision?: string;
  tmlDir?: string;
  artifact?: string;
  signal?: AbortSignal;
};
type PatchCell = {
  x: number;
  y: number;
  blockId?: number | null;
  wallId?: number | null;
  liquidType?: number | null;
  liquidAmount?: number | null;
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
    target?: { name: string; version: string; artifactHash: string };
  };
  working: string;
  world: string;
  root: string;
  workspace: string;
  file: string;
  revision: string;
};

export function readProtectedIndex(
  input: WorldInput & { baseRevision: string },
): Promise<Uint8Array>;

type SaveResult = Omit<Awaited<ReturnType<typeof runNativeEdit>>, "directory"> & {
  hashes: PairHashes;
};

export function saveWorldEdits(
  input: WorldInput & {
    baseRevision: string;
    patch: Iterable<PatchCell>;
  },
): Promise<SaveResult>;
export function saveWorldEdits(
  input: WorldInput & {
    changeId?: string;
    operations?: readonly NativeEditOperation[];
    onAccepted?: () => void;
  },
): Promise<SaveResult | undefined>;

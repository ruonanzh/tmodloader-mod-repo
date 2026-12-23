export const maxWorldBytes: number;
export function moveViewCache(
  directory: string,
  next: string | undefined,
  previous: string,
  move: (from: string, to: string) => void,
): void;
export function createViewCache(worldDir: string): Promise<{
  version: number;
  sha256: string;
  bytes: number;
  parts: number;
  twldSha256?: string;
  mods?: { version: number; sha256: string; bytes: number; parts: number };
}>;

export const maxWorldBytes: number;
export function createViewCache(worldDir: string): Promise<{
  version: number;
  sha256: string;
  bytes: number;
  parts: number;
}>;

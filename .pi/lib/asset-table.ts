import { desktopDotnet, desktopEnv } from "./desktop-dotnet.ts";
import { bundledReader as reader } from "./desktop-helpers.ts";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readPaths } from "./game-paths.ts";

const run = promisify(execFile);
export { reader };
export async function catalog(cwd: string, assembly: string) {
  const dotnet = desktopDotnet();
  const { stdout } = await run(dotnet, [reader(cwd), assembly], {
    windowsHide: true,
    env: desktopEnv(dotnet),
    maxBuffer: 16 * 1024 * 1024,
    timeout: 30000,
  });
  const { table, aliases } = JSON.parse(stdout) as {
    table: string;
    aliases: Record<string, string[]>;
  };
  const dimensions = new Map<string, { width: number; height: number }>();
  for (const row of table.trim().split(/\r?\n/).slice(1)) {
    const [key, w, h] = row.split("\t");
    if (!key || !(+w > 0 && +h > 0))
      throw Error("INVALID_DIMENSIONS: Verify game files.");
    dimensions.set(key.replaceAll("\\", "/"), { width: +w, height: +h });
  }
  if (!dimensions.size) throw Error("EMPTY_DIMENSIONS: Verify game files.");
  return { dimensions, aliases };
}
export async function readDimensions(cwd: string) {
  const { gameAssembly } = readPaths(cwd);
  if (!gameAssembly) throw Error("MISSING_GAME: Configure the game path.");
  return (await catalog(cwd, gameAssembly)).dimensions;
}

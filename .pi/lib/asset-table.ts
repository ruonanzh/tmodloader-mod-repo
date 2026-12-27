import { desktopDotnet, desktopEnv } from "./desktop-dotnet.ts";
import { bundledReader as reader } from "./desktop-helpers.ts";
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { readPaths } from "./game-paths.ts";

const run = promisify(execFile);
export { reader };

async function preferLoaderNames(cwd: string, aliases: Record<string, string[]>) {
  for (const [table, prefix] of Object.entries({
    items: "Item",
    npcs: "NPC",
    projectiles: "Projectile",
  })) {
    const path = join(cwd, "docs", "game-data", table + ".tsv");
    const text = await readFile(path, "utf8").catch(error => {
      if (error.code === "ENOENT") return "";
      throw error;
    });
    for (const row of text.split(/\r?\n/).slice(1)) {
      const [id, key, en, zh] = row.split("\t", 4);
      // Negative NPC net IDs are variants, not separate texture IDs.
      if (!(Number(id) > 0) || !key) continue;
      const asset = "Images/" + prefix + "_" + id;
      const base = aliases[asset]?.slice(1) ?? [];
      aliases[asset] = [
        key,
        en || base.find(name => !/\p{Script=Han}/u.test(name)),
        zh || base.find(name => /\p{Script=Han}/u.test(name)),
      ].filter((name): name is string => !!name);
    }
  }
}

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
  await preferLoaderNames(cwd, aliases);
  return { dimensions, aliases };
}
export async function readDimensions(cwd: string) {
  const { gameAssembly } = readPaths(cwd);
  if (!gameAssembly) throw Error("MISSING_GAME: Configure the game path.");
  return (await catalog(cwd, gameAssembly)).dimensions;
}

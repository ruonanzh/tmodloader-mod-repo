import { execFile } from "node:child_process";
import { dirname } from "node:path";
import { promisify } from "node:util";
import type { RunAsync } from "../../vendor/csharp-game-inspector/lib/host.ts";
import {
  invalidProbeFile,
  probeDll,
} from "../../vendor/csharp-game-inspector/lib/probe.ts";
import { desktopDotnet, desktopEnv } from "./desktop-dotnet.ts";

const run = promisify(execFile);

export function runtimePath() {
  try {
    return desktopDotnet();
  } catch {
    return "";
  }
}

// Preserve the inspector's type metadata flag without inheriting the shell toolchain.
export const runManaged: RunAsync = async (file, args, options) => {
  const env = desktopEnv(file);
  if (options.env?.CSHARP_GAME_INSPECTOR_TYPE_INFO)
    env.CSHARP_GAME_INSPECTOR_TYPE_INFO =
      options.env.CSHARP_GAME_INSPECTOR_TYPE_INFO;
  return run(file, args, {
    env,
    cwd: options.cwd,
    timeout: options.timeoutMs,
    windowsHide: true,
    maxBuffer: 64 * 1024 * 1024,
    encoding: "utf8",
  });
};

export async function ensureProbe(cwd: string) {
  const invalid = invalidProbeFile(cwd);
  if (invalid)
    throw Error(
      "PROBE_INVALID: Restore the bundled API probe. Invalid file: " + invalid,
    );
  const dll = probeDll(cwd);
  return { projectDir: dirname(dll), dll, dotnetPath: desktopDotnet() };
}

export async function smokeProbe(cwd: string): Promise<void> {
  const { projectDir, dll, dotnetPath } = await ensureProbe(cwd);
  const check = async (args: string[]) =>
    (await runManaged(dotnetPath, args, { cwd, timeoutMs: 15000 })).stdout;
  if (!/^Microsoft\.NETCore\.App 10\./m.test(await check(["--list-runtimes"])))
    throw Error("DOTNET_MISSING: Check the Pi Desktop .NET 10 runtime.");
  const output = await check([
    dll,
    "--managed",
    projectDir,
    "--dll",
    "api-probe.dll",
    "--action",
    "search",
    "--target",
    "ApiProbe",
  ]);
  if (!/^TYPE +ApiProbe\r?$/m.test(output))
    throw Error(
      "PROBE_INVALID: The bundled API probe could not find ApiProbe.",
    );
}

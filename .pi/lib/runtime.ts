import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { paths, readPaths, savePaths } from "./game-paths.ts";
import {
  desktopDotnet,
  desktopCsc,
  desktopEnv,
  loaderDotnet,
} from "./desktop-dotnet.ts";

import { smokeProbe } from "./probe.ts";
import {
  bundledReader,
  bundledDiagnostics,
  diagnosticDependencies,
} from "./desktop-helpers.ts";

const run = promisify(execFile);
type Target = "tml" | "code";

async function checkBuild(cwd: string) {
  bundledReader(cwd);
  bundledDiagnostics(cwd);
  const dotnet = desktopDotnet();
  const { stdout } = await run(dotnet, [desktopCsc(), "-version"], {
    cwd,
    env: desktopEnv(dotnet),
    timeout: 15000,
    windowsHide: true,
  });
  if (!/^\d+\.\d+\./.test(stdout.trim()))
    throw Error("Pi Desktop Roslyn is unavailable.");
  const dir = readPaths(cwd).tmlDir;
  if (!dir) return;
  await diagnosticDependencies(dir);
  const bin = loaderDotnet(dir);
  const list = await run(bin, ["--list-runtimes"], {
    cwd,
    env: desktopEnv(bin),
    timeout: 15000,
    windowsHide: true,
  }).catch(() => undefined);
  if (!list?.stdout.match(/^Microsoft\.NETCore\.App 8\./m))
    throw Error(
      "Verify the tModLoader installation in Steam and launch it once. Its .NET 8 runtime is unavailable.",
    );
}

export async function runtime(
  cwd: string,
  target: Target,
  guide: boolean,
  checks = { inspect: smokeProbe, build: checkBuild },
  steamRoots?: string[],
) {
  if (guide && !readPaths(cwd).tmlAssembly)
    paths(cwd, "auto", {}, { steamRoots });
  let result;
  try {
    await checks.inspect(cwd);
    result = paths(cwd, "check", {}, { target });
    if (result.ok && target === "tml") await checks.build(cwd);
    if (result.ok)
      result.text =
        "PASS: Prerequisites detected for " +
        target +
        ". Loader: " +
        (readPaths(cwd).tmlVersion ?? "unknown");
  } catch (error) {
    result = {
      ok: false,
      text:
        "FAIL: " +
        (error as Error).message +
        "\nNEXT: Check the reported component and run check_runtime with target=" +
        target +
        " again.",
    };
  }
  savePaths(cwd, { runtime: { target, ready: result.ok } });
  return result;
}

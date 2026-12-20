import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { paths, readPaths, savePaths } from "./game-paths.ts";
import { delimiter, join, isAbsolute } from "node:path";
import os from "node:os";
const run = promisify(execFile);

// A fresh CLI home triggers SDK first-run setup, including a persistent user PATH edit on Windows.
export const dotnetToolPathEnv = {
  DOTNET_ADD_GLOBAL_TOOLS_TO_PATH: "false",
} as const;

// Candidate discovery adapted from sts2-mod-repo@6a9e411 .pi/lib/dotnet.ts.
export function dotnetCandidates(): string[] {
  const bin = process.platform === "win32" ? "dotnet.exe" : "dotnet";
  const out = (process.env.PATH ?? "")
    .split(delimiter)
    .filter((dir) => isAbsolute(dir))
    .map((dir) => join(dir, bin));
  if (process.env.DOTNET_ROOT && isAbsolute(process.env.DOTNET_ROOT))
    out.push(join(process.env.DOTNET_ROOT, bin));
  out.push(join(os.homedir(), ".dotnet", bin));
  if (process.platform === "win32") {
    out.push("C:\\Program Files\\dotnet\\dotnet.exe");
    if (process.env.LOCALAPPDATA)
      out.push(
        join(process.env.LOCALAPPDATA, "Microsoft", "dotnet", "dotnet.exe"),
      );
  } else if (process.platform === "darwin") {
    out.push("/usr/local/share/dotnet/dotnet");
  }
  return [...new Set(out)];
}

async function query(bin: string, arg: string, cwd: string) {
  try {
    const { stdout } = await run(bin, [arg], {
      cwd,
      windowsHide: true,
      timeout: 10000,
      env: { ...process.env, ...dotnetToolPathEnv },
    });
    return stdout;
  } catch {
    return "";
  }
}

function installed(output: string, pattern: RegExp) {
  return output.split(/\r?\n/).flatMap((line) => {
    const match = line.match(pattern);
    return match ? [Number(match[1])] : [];
  });
}

async function canBuildAndRun(path: string, major: number, cwd: string) {
  const dir = await mkdtemp(join(os.tmpdir(), "terraria-sdk-"));
  const options = {
    cwd,
    windowsHide: true,
    timeout: 60000,
    env: { ...process.env, ...dotnetToolPathEnv },
  };
  try {
    const project = join(dir, "probe.csproj");
    await writeFile(
      project,
      `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup>
      <TargetFramework>net${major}.0</TargetFramework><OutputType>Exe</OutputType>
      <RollForward>Major</RollForward><UseAppHost>false</UseAppHost></PropertyGroup></Project>`,
    );
    await writeFile(join(dir, "Program.cs"), 'System.Console.Write("ok");');
    await run(
      path,
      ["build", project, "-o", join(dir, "out"), "-p:NuGetAudit=false"],
      options,
    );
    const { stdout } = await run(path, [join(dir, "out/probe.dll")], options);
    return stdout.trim() === "ok";
  } catch {
    return false;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function probeDotnet(
  candidates = dotnetCandidates().filter((path) => existsSync(path)),
  list = query,
  verify?: typeof canBuildAndRun,
  cwd = process.cwd(),
) {
  let fallback = { path: "dotnet", rt: [] as number[], sdk: [] as number[] };
  for (const path of candidates) {
    const [runtime, version] = await Promise.all([
      list(path, "--list-runtimes", cwd),
      list(path, "--version", cwd),
    ]);
    const rt = installed(runtime, /^Microsoft\.NETCore\.App (\d+)\./);
    const sdk = installed(version, /^(\d+)\.\d+\.\d+/);
    // The stable tModLoader server still targets .NET 8, even when the SDK is newer.
    if (missingDotnet(rt, sdk).length) {
      if (rt.includes(8) || !fallback.rt.length) fallback = { path, rt, sdk };
      continue;
    }
    if (!verify || (await verify(path, sdk[0], cwd))) return { path, rt, sdk };
  }
  return fallback;
}

// Recheck SDK selection on every call, but only compile during setup checks.
export async function selectDotnet(cwd = process.cwd()) {
  const preferred = readPaths(cwd).runtime?.dotnet;
  const candidates = dotnetCandidates().filter((path) => existsSync(path));
  candidates.sort((a, b) => Number(b === preferred) - Number(a === preferred));
  const { path, sdk } = await probeDotnet(candidates, query, undefined, cwd);
  return { path, major: sdk[0] ?? 0 };
}

export async function dotnetPath(cwd = process.cwd()) {
  return (await selectDotnet(cwd)).path;
}
function missingDotnet(runtimes: number[], sdks: number[]) {
  const missing: string[] = [];
  if (!runtimes.includes(8)) missing.push(".NET 8 runtime");
  if (!sdks.some((v) => v >= 8)) missing.push(".NET SDK 8 or later");
  return missing;
}

export function assess(
  target: "tml" | "code",
  game: boolean,
  tml: boolean,
  runtimes: number[],
  sdks: number[],
  guide = false,
) {
  const missing = missingDotnet(runtimes, sdks);
  const steps: string[] = [];
  if (missing.length)
    steps.push(
      "Get " +
        missing.join(" and ") +
        " from https://dotnet.microsoft.com/download/dotnet/8.0 .",
    );
  if (!game) {
    missing.push("Terraria");
    steps.push("Locate Terraria with try_set_game_dir.");
  }
  if (target === "tml" && !tml) {
    missing.push("tModLoader");
    steps.push(
      "If necessary, install tModLoader from https://store.steampowered.com/app/1281930/ . Then run try_set_game_dir to locate tModLoader automatically. If tmlDir is still missing, ask the player for the installation directory and run set_game_dir with tmlDir.",
    );
  }
  const ready = missing.length === 0;
  const detail = JSON.stringify({
    target,
    game,
    tml,
    runtimes,
    sdks,
    missing,
    buildVerified: false,
  });
  return {
    ok: ready,
    text: ready
      ? "PASS: Prerequisites detected. " + detail
      : "FAIL: Missing prerequisites. " +
        detail +
        (guide
          ? "\nNEXT: " +
            steps.join(" ") +
            " Run check_runtime with target=" +
            target +
            " after setup. This tool did not install software."
          : "\nNEXT: Use install_runtime with target " +
            target +
            " for guidance."),
  };
}
export async function runtime(
  cwd: string,
  target: "tml" | "code",
  guide: boolean,
  probe = () =>
    probeDotnet(undefined, query, (path) => canBuildAndRun(path, 8, cwd), cwd),
  steamRoots?: string[],
) {
  const { rt, sdk, path } = await probe();
  if (guide && target === "tml" && !readPaths(cwd).tmlAssembly)
    paths(cwd, "auto", {}, { steamRoots });
  const p = readPaths(cwd);
  // With no loader recorded, let assess report the missing dependency and setup steps.
  const checked = missingDotnet(rt, sdk).length
    ? undefined
    : paths(cwd, "check", {}, { target: p.tmlAssembly ? target : undefined });
  const result =
    checked && !checked.ok
      ? checked
      : assess(
          target,
          checked?.ok ?? !!p.gameAssembly,
          !!p.tmlAssembly && existsSync(p.tmlAssembly),
          rt,
          sdk,
          guide,
        );
  if (target === "tml" && checked?.ok !== false)
    result.text +=
      "\nLoader: " +
      (p.tmlVersion ?? "unknown") +
      " Branch: " +
      (p.tmlBranch ?? "unknown");
  savePaths(cwd, {
    runtime: { target, rt, sdk, dotnet: path, ready: result.ok },
  });
  return result;
}

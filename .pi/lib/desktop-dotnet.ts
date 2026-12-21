// Adapted from sts2-mod-repo. Resolve paths on every use, including after app updates.
import { statSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";

function desktopFile(path: string | undefined, name: string) {
  if (
    path &&
    isAbsolute(path) &&
    statSync(path, { throwIfNoEntry: false })?.isFile()
  )
    return path;
  throw new Error(
    "TOOLCHAIN_UNAVAILABLE: Check the Pi Desktop installation and restart the app. Missing " +
      name +
      ".",
  );
}
export const desktopDotnet = () =>
  desktopFile(process.env.PI_DESKTOP_DOTNET, ".NET runtime");
export const desktopCsc = () =>
  desktopFile(process.env.PI_DESKTOP_CSC, "Roslyn");
export const loaderDotnet = (dir: string) =>
  join(dir, "dotnet", process.platform === "win32" ? "dotnet.exe" : "dotnet");
export function desktopEnv(dotnet: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    PATH: "",
    DOTNET_ROOT: dirname(dotnet),
    DOTNET_CLI_TELEMETRY_OPTOUT: "1",
  };
  for (const key of [
    "SystemRoot",
    "TEMP",
    "TMP",
    "TMPDIR",
    "HOME",
    "USERPROFILE",
    "LANG",
  ]) {
    if (process.env[key]) env[key] = process.env[key];
  }
  return env;
}

import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { desktopCsc } from "./desktop-dotnet.ts";

// Git can check out runtimeconfig JSON with CRLF on Windows.
export function helperHash(file: string) {
  const bytes = file.endsWith(".json")
    ? readFileSync(file, "utf8").replaceAll("\r\n", "\n")
    : readFileSync(file);
  return createHash("sha256").update(bytes).digest("hex");
}

function bundled(cwd: string, tool: string, name: string) {
  const dir = resolve(cwd, "tools", tool, "dist");
  try {
    const hashes = JSON.parse(readFileSync(join(dir, "sha256.json"), "utf8"));
    for (const file of [name + ".dll", name + ".runtimeconfig.json"]) {
      if (helperHash(join(dir, file)) !== hashes[file])
        throw Error("SHA-256 mismatch for " + file);
    }
  } catch (cause) {
    throw Error(
      "INVALID_HELPER: Update the workspace to restore " + tool + ".",
      { cause },
    );
  }
  return join(dir, name + ".dll");
}

export const bundledReader = (cwd: string) =>
  bundled(cwd, "xnb-reader", "reader");
export const bundledDiagnostics = (cwd: string) =>
  bundled(cwd, "tml-diagnostics", "check");

export async function hjsonPath(tmlDir: string) {
  const dependencies = JSON.parse(
    await readFile(join(tmlDir, "tModLoader.deps.json"), "utf8"),
  );
  const pkg = Object.keys(dependencies.libraries).find((s) =>
    /^hjson\/\d+\.\d+\.\d+$/i.test(s),
  );
  if (!pkg) throw Error("HJSON_DEPENDENCY: Check tModLoader.deps.json");
  const runtime = Object.values<any>(dependencies.targets).find(
    (t) => t[pkg]?.runtime,
  )?.[pkg].runtime;
  const dll = Object.keys(runtime ?? {}).find((s) =>
    /^lib\/[\w.]+\/Hjson\.dll$/.test(s),
  );
  if (!dll) throw Error("HJSON_DEPENDENCY: Check Hjson runtime library");
  return resolve(tmlDir, "Libraries", pkg.toLowerCase(), dll);
}

export async function diagnosticDependencies(
  tmlDir: string,
): Promise<[string, string]> {
  const roslyn = dirname(desktopCsc());
  const hjson = await hjsonPath(tmlDir);
  for (const path of [
    join(roslyn, "Microsoft.CodeAnalysis.dll"),
    join(roslyn, "Microsoft.CodeAnalysis.CSharp.dll"),
    hjson,
  ]) {
    const file = statSync(path, { throwIfNoEntry: false });
    if (!file?.isFile() || !file.size)
      throw Error("MISSING_DEPENDENCY: Check " + path);
  }
  return [roslyn, hjson];
}

// Maintainers only. Run with the .NET 9 SDK and the Desktop Roslyn and game paths.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  diagnosticDependencies,
  helperHash,
} from "../.pi/lib/desktop-helpers.ts";
import { readPaths } from "../.pi/lib/game-paths.ts";

const cwd = resolve(import.meta.dirname, "..");
const tml = process.env.TML_DIAGNOSTIC_DIR || readPaths(cwd).tmlDir;
if (!tml) throw Error("Set TML_DIAGNOSTIC_DIR.");
const [roslyn, hjson] = await diagnosticDependencies(tml);
const properties = ["-p:HjsonPath=" + hjson, "-p:RoslynPath=" + roslyn];

for (const [tool, name, args] of [
  ["xnb-reader", "reader", []],
  ["tml-diagnostics", "check", properties],
]) {
  const dir = join(cwd, "tools", tool);
  const out = join(dir, "bin", "helpers");
  execFileSync(
    "dotnet",
    [
      "build",
      name + ".csproj",
      "-c",
      "Release",
      "-o",
      out,
      "-p:NuGetAudit=false",
      "-p:DebugType=None",
      ...args,
    ],
    { cwd: dir, stdio: "inherit" },
  );
  const dest = join(dir, "dist");
  mkdirSync(dest, { recursive: true });
  const hashes = {};
  for (const file of [name + ".dll", name + ".runtimeconfig.json"]) {
    copyFileSync(join(out, file), join(dest, file));
    hashes[file] = helperHash(join(dest, file));
  }
  writeFileSync(
    join(dest, "sha256.json"),
    JSON.stringify(hashes, null, 2) + "\n",
  );
}

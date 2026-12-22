import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

test("the preset ModSystem imports complete pairs and preserves existing saves", (t) => {
  const dotnet = process.env.DOTNET_HOST_PATH || "dotnet";
  const sdks = spawnSync(dotnet, ["--list-sdks"], { encoding: "utf8" });
  if (sdks.error?.code === "ENOENT") return t.skip("dotnet SDK is unavailable");
  assert.ifError(sdks.error);
  assert.equal(sdks.status, 0, sdks.stderr);
  const sdk = sdks.stdout.trim().split("\n").at(-1)?.match(/^(\d+)\./);
  if (!sdk || Number(sdk[1]) < 8)
    return t.skip("a .NET 8 or newer SDK is required");

  const root = mkdtempSync(join(tmpdir(), "preset-import-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  copyFileSync(
    new URL("../tools/presets/AutoPresetImport.cs", import.meta.url),
    join(root, "AutoPresetImport.cs"),
  );
  copyFileSync(
    new URL("./fixtures/preset-import/Program.cs", import.meta.url),
    join(root, "Program.cs"),
  );
  writeFileSync(
    join(root, "PresetImport.csproj"),
    `
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net${sdk[1]}.0</TargetFramework>
    <OutputType>Exe</OutputType>
    <Nullable>enable</Nullable>
  </PropertyGroup>
</Project>
  `,
  );
  const run = spawnSync(dotnet, ["run", "--", root], {
    cwd: root,
    encoding: "utf8",
    timeout: 120_000,
  });
  assert.ifError(run.error);
  assert.equal(run.status, 0, run.stdout + run.stderr);
});

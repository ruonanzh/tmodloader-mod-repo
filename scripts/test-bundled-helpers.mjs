import test from "node:test";
import assert from "node:assert/strict";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  bundledDiagnostics,
  bundledReader,
  diagnosticDependencies,
} from "../.pi/lib/desktop-helpers.ts";

for (const [dir, name, locate] of [
  ["xnb-reader", "reader", bundledReader],
  ["tml-diagnostics", "check", bundledDiagnostics],
]) {
  test(
    dir +
      " validates its helper and runtime configuration without bundling host dependencies",
    (t) => {
      const cwd = mkdtempSync(join(tmpdir(), "helper-check-"));
      t.after(() => rmSync(cwd, { recursive: true, force: true }));
      const dist = join("tools", dir, "dist");
      const copy = join(cwd, dist);
      cpSync(dist, copy, { recursive: true });
      const dll = name + ".dll";
      const config = name + ".runtimeconfig.json";
      assert.equal(locate(cwd), join(copy, dll));
      for (const file of [dll, config]) {
        const path = join(copy, file);
        const original = readFileSync(path);
        writeFileSync(path, "corrupt");
        assert.throws(() => locate(cwd), /HELPER/);
        writeFileSync(path, original);
      }
      assert.deepEqual(
        readdirSync(dist).sort(),
        [dll, config, "sha256.json"].sort(),
      );
      assert.equal(
        JSON.parse(readFileSync(join(dist, config), "utf8")).runtimeOptions
          .rollForward,
        "Major",
      );
      rmSync(join(copy, dll));
      assert.throws(() => locate(cwd), /HELPER/);
    },
  );
}

test("diagnostics requires both host Roslyn libraries and the game's Hjson", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "diagnostic-deps-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const previous = process.env.PI_DESKTOP_CSC;
  t.after(() => {
    if (previous === undefined) delete process.env.PI_DESKTOP_CSC;
    else process.env.PI_DESKTOP_CSC = previous;
  });
  process.env.PI_DESKTOP_CSC = join(root, "csc.dll");
  writeFileSync(process.env.PI_DESKTOP_CSC, "fixture");
  const pkg = "Hjson/1.0.0";
  const lib = "lib/netstandard1.3";
  const hjsonDir = join(root, "Libraries", pkg.toLowerCase(), lib);
  mkdirSync(hjsonDir, { recursive: true });
  writeFileSync(
    join(root, "tModLoader.deps.json"),
    JSON.stringify({
      libraries: { [pkg]: {} },
      targets: {
        fixture: { [pkg]: { runtime: { [lib + "/Hjson.dll"]: {} } } },
      },
    }),
  );
  const hjson = join(hjsonDir, "Hjson.dll");
  for (const file of [
    join(root, "Microsoft.CodeAnalysis.dll"),
    join(root, "Microsoft.CodeAnalysis.CSharp.dll"),
    hjson,
  ]) {
    await assert.rejects(diagnosticDependencies(root), /MISSING_DEPENDENCY/);
    writeFileSync(file, "fixture");
  }
  assert.deepEqual(await diagnosticDependencies(root), [root, hjson]);
});

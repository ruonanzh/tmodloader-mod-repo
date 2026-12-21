import test from "node:test";
import assert from "node:assert/strict";
import { paths, readPaths, savePaths } from "../.pi/lib/game-paths.ts";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("Desktop paths must be absolute and current. The game uses its own runtime.", async () => {
  const { desktopDotnet, desktopCsc, desktopEnv, loaderDotnet } =
    await import("../.pi/lib/desktop-dotnet.ts");
  const original = process.env;
  try {
    process.env = {
      ...original,
      PI_DESKTOP_DOTNET: "dotnet",
      PI_DESKTOP_CSC: "csc.dll",
    };
    assert.throws(desktopDotnet, /Pi Desktop/);
    assert.throws(desktopCsc, /Pi Desktop/);
    process.env.PI_DESKTOP_DOTNET = process.execPath;
    assert.equal(desktopDotnet(), process.execPath);
    assert.equal(desktopEnv(process.execPath).PATH, "");
    assert.equal(
      loaderDotnet(tmpdir()),
      join(
        tmpdir(),
        "dotnet",
        process.platform === "win32" ? "dotnet.exe" : "dotnet",
      ),
    );
  } finally {
    process.env = original;
  }
});

for (const target of ["tml", "code"])
  test(
    target + " checks the bundled tools and recorded paths without an SDK",
    async (t) => {
      const { runtime } = await import("../.pi/lib/runtime.ts");
      const cwd = mkdtempSync(join(tmpdir(), "tml-runtime-"));
      t.after(() => rmSync(cwd, { recursive: true, force: true }));
      const ready = { inspect: async () => {}, build: async () => {} };
      const game = join(cwd, "Terraria.exe");
      writeFileSync(game, "");
      assert(paths(cwd, "set", { gameDir: cwd }, { steamRoots: [] }).ok);
      for (const guide of [false, true]) {
        const result = await runtime(cwd, target, guide, ready, []);
        assert(!result.ok);
        assert.match(result.text, /tModLoader/);
        assert.match(result.text, /NEXT:.*try_set_game_dir/);
      }
      writeFileSync(join(cwd, "tModLoader.dll"), "");
      assert(paths(cwd, "set", { tmlDir: cwd }, { steamRoots: [] }).ok);
      assert.equal(
        (await runtime(cwd, target, false, ready)).ok,
        target === "code",
      );
      mkdirSync(join(cwd, "Content"));
      assert((await runtime(cwd, target, false, ready)).ok);
      assert.deepEqual(readPaths(cwd).runtime, { target, ready: true });
      savePaths(cwd, { tmlRoot: join(cwd, "stale") });
      for (const guide of [true, false]) {
        const result = await runtime(cwd, target, guide, {
          ...ready,
          inspect: async () => {
            throw Error("Broken toolchain");
          },
        });
        assert.match(result.text, /FAIL:.*Broken toolchain.*\nNEXT:/);
        assert.doesNotMatch(result.text, /SDK|nuget/i);
        assert.equal(readPaths(cwd).runtime.ready, false);
        assert.deepEqual(
          await runtime(cwd, target, guide, ready),
          paths(cwd, "check"),
        );
      }
      assert(paths(cwd, "set", { gameDir: cwd }, { steamRoots: [] }).ok);
      assert((await runtime(cwd, target, false, ready)).ok);
      rmSync(game);
      assert.deepEqual(
        await runtime(cwd, target, false, ready),
        paths(cwd, "check"),
      );
    },
  );

test(
  "inspection remains available without the compiler",
  { skip: !process.env.PI_DESKTOP_DOTNET || !readPaths(".").tmlAssembly },
  async (t) => {
    const { runtime } = await import("../.pi/lib/runtime.ts");
    const cwd = mkdtempSync(join(tmpdir(), "tml-desktop-"));
    t.after(() => rmSync(cwd, { recursive: true, force: true }));
    const { cpSync } = await import("node:fs");
    for (const f of [
      "tools/api-probe",
      "vendor/csharp-game-inspector/revision.json",
      "tools/xnb-reader/dist",
      "tools/tml-diagnostics/dist",
      ".gamer-agent.local.json",
    ]) {
      cpSync(f, join(cwd, f), {
        recursive: true,
        filter: (p) => !/(^|[\\/])(bin|obj)$/.test(p),
      });
    }
    const original = process.env;
    try {
      process.env = { ...original, PATH: "" };
      delete process.env.PI_DESKTOP_CSC;
      assert((await runtime(cwd, "code", false)).ok);
      assert.match((await runtime(cwd, "tml", false)).text, /FAIL:.*Roslyn/);
      writeFileSync(join(cwd, "tools/api-probe/api-probe.dll"), "bad");
      assert.match(
        (await runtime(cwd, "code", false)).text,
        /FAIL:.*PROBE_INVALID/,
      );
    } finally {
      process.env = original;
    }
  },
);

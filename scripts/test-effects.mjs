import assert from "node:assert/strict";
import { test } from "node:test";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { effectPlan, checkEffect } from "../tools/headless-test/effect.ts";

test("effect selects local scripts and runs an optional control per script", (t) => {
  const root = mkdtempSync(join(tmpdir(), "effect-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, ".preview", "tests");
  mkdirSync(dir, { recursive: true });
  assert.throws(() => effectPlan(root, []), /No tests/);
  for (const file of ["weapon.cs", "npc-debuff.cs", "info.txt"])
    writeFileSync(join(dir, file), "// test");
  assert.deepEqual(effectPlan(root, []), {
    files: ["npc-debuff.cs", "weapon.cs"],
    control: false,
  });
  assert.deepEqual(effectPlan(root, ["weapon.cs", "--control"]), {
    files: ["weapon.cs"],
    control: true,
  });
  for (const arg of ["../weapon.cs", "missing.cs", "--bad", "info.txt"])
    assert.throws(() => effectPlan(root, [arg]));
  assert.throws(() => effectPlan(root, ["weapon.cs", "npc-debuff.cs"]));
  symlinkSync(dir, join(dir, "link.cs"), "junction");
  assert.throws(() => effectPlan(root, []));
});

test("effect rejects missing, stale, failed and wrong-target observations", () => {
  const expected = { run: "id", name: "Example", file: "weapon.cs" };
  const ok = {
    ...expected,
    loaded: ["ModLoader", "LabEffect", "Example"],
    ok: true,
    result: { damage: 20 },
  };
  checkEffect(ok, expected);
  for (const change of [
    { run: "old" },
    { file: "other.cs" },
    { name: "" },
    { loaded: [] },
    { ok: false },
    { result: null },
  ])
    assert.throws(() => checkEffect({ ...ok, ...change }, expected));
  checkEffect(
    { ...ok, name: "", loaded: ["ModLoader", "LabEffect"] },
    { ...expected, name: "" },
  );
});

test("one effect bundle supports both setup and loaded-world scripts", async (t) => {
  const { stageEffects } = await import("../tools/headless-test/effect.ts");
  const { existsSync, copyFileSync } = await import("node:fs");
  const root = mkdtempSync(join(tmpdir(), "effect-bundle-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, ".preview", "tests");
  mkdirSync(dir, { recursive: true });
  for (const script of ["recipe/registration.cs", "world/persistence.cs"])
    copyFileSync(join("reference/effect-tests", script), join(dir, script.split("/")[1]));
  const source = stageEffects(root, effectPlan(root, []).files, root);
  for (const file of ["Test_registration.cs", "Test_persistence.cs", "Ticks.cs", "WorldSnapshot.cs"])
    assert.ok(existsSync(join(source, file)), file);
});

test("the shared headless example mutes all three game volume channels", async () => {
  const { readFileSync } = await import("node:fs");
  const settings = JSON.parse(readFileSync("reference/effect-tests/config.json", "utf8"));
  assert.ok(settings.LastLaunchedVersion >= 219);
  for (const channel of ["VolumeMusic", "VolumeSound", "VolumeAmbient"])
    assert.equal(settings[channel], 0, channel);
});

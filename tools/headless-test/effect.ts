import assert from "node:assert/strict";
import { copyFileSync, cpSync, lstatSync, readdirSync } from "node:fs";
import { join } from "node:path";

export function effectPlan(dir: string, args: string[]) {
  const control = args.includes("--control");
  const selected = args.filter((a) => a !== "--control");
  assert.ok(
    selected.length <= 1 && args.length === selected.length + Number(control),
    "Expected [file.cs] [--control]",
  );
  const preview = join(dir, ".preview");
  const folder = join(preview, "tests");
  for (const path of [preview, folder])
    assert.ok(lstatSync(path).isDirectory(), path);
  const names = readdirSync(folder)
    .filter((f) => /\.cs$/i.test(f))
    .sort();
  const files = selected.length ? selected : names;
  assert.ok(files.length, "No tests in .preview/tests");
  const classes = new Set<string>();
  for (const file of files) {
    assert.ok(
      names.includes(file) &&
        /^[a-z_]\w*(-\w+)*\.cs$/i.test(file) &&
        lstatSync(join(folder, file)).isFile(),
      "Invalid test file: " + file,
    );
    const key = file.toLowerCase().replaceAll("-", "");
    assert.ok(!classes.has(key), "Duplicate test class: " + file);
    classes.add(key);
  }
  return { files, control };
}

export function stageEffects(dir: string, files: string[], root: string) {
  const source = join(root, "LabEffect");
  cpSync(join(import.meta.dirname, "LabEffect"), source, { recursive: true });
  for (const file of ["Ticks.cs", "HeadlessLink.cs", "WorldSnapshot.cs"])
    copyFileSync(
      join(import.meta.dirname, "LabTick", file),
      join(source, file),
    );
  for (const file of files)
    copyFileSync(
      join(dir, ".preview", "tests", file),
      join(source, "Test_" + file),
    );
  return source;
}

export function loaded(actual: string[], probe: string, name: string) {
  assert.deepEqual(
    [...actual].sort(),
    ["ModLoader", probe, ...(name ? [name] : [])].sort(),
  );
}

export function checkEffect(
  r: any,
  expected: { run: string; name: string; file: string },
) {
  assert.equal(r.run, expected.run);
  assert.equal(r.name, expected.name);
  assert.equal(r.file, expected.file);
  loaded(r.loaded, "LabEffect", expected.name);
  assert.equal(r.ok, true, r.error ?? "Test failed");
  assert.ok(r.result != null, "Missing test result");
}

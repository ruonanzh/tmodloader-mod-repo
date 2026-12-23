import assert from "node:assert/strict";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { resolve, join } from "node:path";
import { validate, verified } from "../../.pi/lib/mod-artifacts.ts";
import { exercise } from "../../tools/headless-test/run.ts";

const [loader, output] = process.argv.slice(2);
assert.ok(loader && output, "Expected tML directory and scratch directory");
const tmlDir = resolve(loader),
  root = mkdtempSync(join(resolve(output), "accept-"));
console.log(root);
const mod = join(root, "your_mods", "clay_recipe");
mkdirSync(mod, { recursive: true });
cpSync(
  join(import.meta.dirname, "../../reference/example_mod/clay_recipe"),
  mod,
  { recursive: true },
);
writeFileSync(
  join(root, ".gamer-agent.local.json"),
  JSON.stringify({ tmlDir, tmlAssembly: join(tmlDir, "tModLoader.dll") }),
);
const tests = join(mod, ".preview", "tests");
mkdirSync(tests, { recursive: true });
for (const file of ["recipe/registration.cs", "world/persistence.cs"]) {
  cpSync(
    join(import.meta.dirname, "../../reference/effect-tests", file),
    join(tests, file.split("/")[1]),
  );
}
const source = join(mod, "src", "EarthToClay", "EarthToClay.cs");
const original = readFileSync(source, "utf8");
assert.ok(original.includes(".Register();"));
for (const stage of ["registered", "missing", "restored"]) {
  writeFileSync(
    source,
    stage === "missing" ? original.replace(".Register();", ";") : original,
  );
  const result = await validate(mod);
  assert.equal(result.ok, true, result.text);
  const target = await verified(mod);
  const dir = join(root, stage);
  const files =
    stage === "restored"
      ? ["registration.cs", "persistence.cs"]
      : ["registration.cs"];
  const ok = await exercise(
    target,
    { dir: mod, files, control: stage === "restored" },
    dir,
  );
  const { tests: results } = JSON.parse(
    readFileSync(join(dir, "results.json"), "utf8"),
  );
  assert.equal(ok, stage !== "missing", JSON.stringify(results));
  for (const { file, phase } of results) {
    const config = JSON.parse(readFileSync(join(dir, file, phase, "save/config.json"), "utf8"));
    for (const key of ["VolumeMusic", "VolumeSound", "VolumeAmbient"])
      assert.equal(config[key], 0, key);
  }
  if (!ok) assert.match(results[0].error, /Expected one clay recipe, got 0/);
  if (stage === "restored") {
    const file = "persistence.cs";
    const world = results.filter((t) => t.file === file);
    assert.deepEqual(
      world.map((t) => t.phase),
      ["control", "modified", "reload"],
    );
    assert.equal(world[2].result.reloaded, true);
    const report = JSON.parse(
      readFileSync(join(dir, file, "worlds.json"), "utf8"),
    );
    assert.ok(report.differences.generation && report.differences.reload);
  }
  console.log("PASS", stage, target.artifactHash);
}

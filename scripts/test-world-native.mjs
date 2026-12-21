import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createGenerator } from "../tools/world/native.ts";
import { tmodBytes } from "./fixtures/tmod.mjs";

const options = {
  size: "small",
  difficulty: "classic",
  evil: "random",
  seed: "4809852",
  name: "Candidate",
};

async function setup(t) {
  const root = await mkdtemp(join(tmpdir(), "tml-native-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = join(root, "staging");
  await mkdir(dir);
  return { root, dir };
}

test("rejects invalid generation settings before invoking the loader", async (t) => {
  const { root, dir } = await setup(t);
  const generate = await createGenerator("unused", root);
  for (const invalid of [
    { size: "other" }, { difficulty: "other" }, { evil: "other" },
    { name: "" }, { name: "world\nseed=injected" }, { name: "é".repeat(28) },
    { seed: " " }, { seed: "42\r\nport=7777" }, { seed: "1".repeat(40) },
  ]) {
    await assert.rejects(generate({ ...options, ...invalid }, dir), /Invalid world/);
  }
  assert.deepEqual(await readdir(dir), []);
});

test("requires an empty candidate directory before invoking the loader", async (t) => {
  const { root, dir } = await setup(t);
  const generate = await createGenerator("unused", root);
  await writeFile(join(dir, "world.wld"), "keep");
  await assert.rejects(generate(options, dir), /Empty candidate directory/);
  assert.deepEqual(await readdir(dir), ["world.wld"]);
});

test("keeps generation outputs inside the bound project", async (t) => {
  const { root } = await setup(t);
  const elsewhere = await setup(t);
  const generate = await createGenerator("unused", root);
  await assert.rejects(generate(options, elsewhere.dir), /Candidate directory outside project/);
  assert.deepEqual(await readdir(elsewhere.dir), []);
});

test("validates the target hash, package identity, build version, and reserved names", async (t) => {
  const { root } = await setup(t);
  const artifact = join(root, "artifact.tmod");
  const bytes = tmodBytes("Target");
  const artifactHash = createHash("sha256").update(bytes).digest("hex");
  await writeFile(artifact, bytes);
  const target = { artifact, artifactHash, name: "Target", version: "1.0.0" };
  const generator = await createGenerator("unused", root, target);
  assert.equal(typeof generator, "function");
  for (const invalid of [
    { artifactHash: "0".repeat(64) },
    { name: "Different" },
    { name: "labworld" },
    { name: "ModLoader" },
    { version: "1.0.1" },
  ]) {
    await assert.rejects(createGenerator("unused", root, { ...target, ...invalid }), /Target|Reserved/);
  }
  const dir = join(root, "staging");
  await writeFile(artifact, tmodBytes("Target", "2"));
  await assert.rejects(generator(options, dir), /Target artifact hash/);
});

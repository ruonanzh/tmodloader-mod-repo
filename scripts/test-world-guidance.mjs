import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("the mod creator links directly to both world workflows", () => {
  const entry = read(".pi/skills/mod-creator/SKILL.md");
  for (const skill of ["world-generation", "world-edit"]) {
    const path = ".pi/skills/" + skill + "/SKILL.md";
    assert.match(entry, new RegExp("\\|[^\\n]+\\]\\(\\.\\./" + skill + "/SKILL.md"));
    assert.ok(read(path));
  }
});

test("world editing provides a directly usable view_world crop example", () => {
  const skill = read(".pi/skills/world-edit/SKILL.md");
  assert.match(skill, /`view_world`/);
  const examples = [...skill.matchAll(/```json\s+([\s\S]*?)```/g)];
  const args = examples.map((match) => JSON.parse(match[1]));
  assert.ok(args.some((example) => Object.keys(example).length === 1 &&
    example.world === "your_mods/star/worlds/3c73a2c1-2b3e-4150-b26c-b91ef4931a96/project.world.json"));
  const crop = args.find((example) => example.x !== undefined);
  assert.deepEqual(crop, {
    world: "your_mods/star/worlds/3c73a2c1-2b3e-4150-b26c-b91ef4931a96/project.world.json",
    x: 2100,
    y: 250,
    width: 600,
    height: 360,
    out: "your_mods/star/.preview/island_v1.png",
  });
});

test("the edit API reference lists the persisted tile fields", () => {
  const guide = read("tools/world/README.md").split("### Apply persistent edits from a script")[1];
  for (const field of [
    "blockId", "wallId", "blockColor", "wallColor", "liquidType",
    "liquidAmount", "slope", "frameX", "frameY",
  ]) {
    assert.ok(guide.includes("`" + field + "`"), field);
  }
});

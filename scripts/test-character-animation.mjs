import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { decodePng, encodePng } from "../.pi/lib/art-png.ts";
import { newImage } from "../.pi/lib/static-art.ts";

const skill = name => readFileSync(`.pi/skills/${name}/SKILL.md`, "utf8");

test("character skills connect artwork to the correct frame selectors", () => {
  for (const [name, selector] of Object.entries({
    npc: /NPC\.frame\.Y/,
    boss: /NPC\.frame\.Y/,
    summon: /Projectile\.frame/,
    mount: /MountData\.playerYOffsets/,
    "town-npc": /AnimationType/,
  })) {
    assert.ok(skill("2d-animation").includes(`../${name}/SKILL.md`), name);
    assert.ok(selector.test(skill(name)), name);
  }
});

test("the assembly example keeps all eight walk and six attack frames unchanged", t => {
  const dir = mkdtempSync(join(tmpdir(), "combine-actions-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const files = ["walk.png", "attack.png", "combined.png"].map(n => join(dir, n));
  const inputs = [8, 6].map((count, i) => {
    const sheet = newImage(144, 116 * count);
    for (let frame = 0; frame < count; frame++) {
      const offset = 4 * ((116 * frame + 40) * 144 + 20 + 2 * frame);
      sheet.rgba.writeUInt32BE(((frame + 1) << 24) | (i << 16) | 255, offset);
    }
    writeFileSync(files[i], encodePng(sheet));
    return sheet.rgba;
  });
  execFileSync(process.execPath, ["tools/art-card/examples/combine-actions.mjs", ...files]);
  const { width, height, rgba } = decodePng(readFileSync(files[2]));
  assert.deepEqual([width, height], [144, 116 * 14]);
  assert.deepEqual(rgba, Buffer.concat(inputs));
});

test("the animation examples share each character's approved frame and canvas", () => {
  const calls = [
    ...skill("2d-animation").matchAll(/```json\s+([\s\S]*?)```/g),
  ].map((m) => JSON.parse(m[1]));
  const assassin = calls.filter(
    (p) => p.action === "animate" && p.source.includes("/assassin/"),
  );
  assert.deepEqual(
    assassin.map((p) => [p.frames.length, p.duration]),
    [
      [8, 0.8],
      [6, 0.8],
    ],
  );
  const sheet = skill("2d-sheet").match(/combine-actions\.mjs([\s\S]*?)```/)[1];
  const [walk, attack, combined] = sheet.match(/your_mods\/[^\s]+\.png/g);
  assert.deepEqual(
    [walk, attack],
    assassin.map((p) => p.out),
  );
  assert.ok(combined && !calls.some((p) => p.out === combined), combined);
  const firsts = new Map();
  for (const job of calls.filter(
    (p) => p.type === "video" && p.action === "generate",
  )) {
    const project = job.out.split("/")[1];
    const pose = calls.find(
      (p) =>
        p.type === "first_frame" &&
        p.out.replace(/\.png$/, ".first.png") === job.firstFrame,
    );
    assert.ok(pose);
    if (firsts.has(project)) assert.equal(firsts.get(project), job.firstFrame);
    firsts.set(project, job.firstFrame);
    for (const action of calls.filter((p) => p.source === job.out))
      assert.deepEqual(
        action.size,
        pose.size.map((n) => 2 * Math.ceil(n / 0.9)),
      );
  }
  assert.ok(firsts.size >= 2);
});

test("NPC drawing examples distinguish source direction and the default ground offset", () => {
  const npc = skill("npc");
  assert.match(npc, /NPC\.spriteDirection = NPC\.direction;/);
  assert.match(npc, /NPC\.spriteDirection = -NPC\.direction;/);
  assert.match(npc, /DrawOffsetY = 20f - 4f;/);
  assert.match(skill("town-npc"), /DrawOffsetY = 34f - 4f;/);
  for (const name of ["2d-npc", "boss"]) assert.match(skill(name), /npc\/SKILL.md#set-the-facing-direction/);
});

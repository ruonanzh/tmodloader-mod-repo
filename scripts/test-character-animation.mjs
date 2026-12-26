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
  assert.ok(skill("2d-sheet").includes("align-actions.mjs"));
});

test("alignment example keeps movement, order and separate frame boundaries", t => {
  const dir = mkdtempSync(join(tmpdir(), "align-actions-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const files = ["fly.png", "cast.png", "combined.png"].map(n => join(dir, n));
  for (const [i, width] of [172, 224].entries()) {
    const sheet = newImage(width, 152 * 8);
    for (let frame = 0; frame < 8; frame++) {
      const x = 20 + 2 * frame;
      for (let y = 0; y < 10; y++) {
        const start = ((152 * frame + 40 + y) * width + x) * 4;
        sheet.rgba.fill(Buffer.from([frame + 1, i, 255, 255]), start, start + 40);
      }
    }
    writeFileSync(files[i], encodePng(sheet));
  }
  execFileSync(process.execPath, ["tools/art-card/examples/align-actions.mjs", ...files]);
  const { width, height, rgba } = decodePng(readFileSync(files[2]));
  assert.deepEqual([width, height], [224, 152 * 16]);
  for (let i = 0; i < 16; i++) {
    const pixels = rgba.subarray(i * width * 152 * 4, (i + 1) * width * 152 * 4);
    const first = pixels.findIndex((v, j) => j % 4 === 3 && v !== 0);
    assert.ok(first >= 0);
    assert.equal(pixels[first - 3], i % 8 + 1);
    assert.equal(pixels[first - 2], i < 8 ? 0 : 1);
    const x = Math.floor(first / 4) % width;
    assert.equal(x % 2, 0);
    assert.equal(x, (i < 8 ? 46 : 20) + 2 * (i % 8));
    assert.equal(Math.floor(first / (4 * width)), 40);
    assert.equal(pixels.filter((a,j) => j % 4 === 3 && a).length, 100);
  }
});

test("the animation examples share each character's approved frame and canvas", () => {
  const calls=[...skill("2d-animation").matchAll(/```json\s+([\s\S]*?)```/g)].map(m=>JSON.parse(m[1]));
  const firsts=new Map();
  for (const job of calls.filter(p=>p.type==="video"&&p.action==="generate")) {
    const project=job.out.split("/")[1];
    const pose=calls.find(p=>p.type==="first_frame"&&p.out.replace(/\.png$/, ".first.png")===job.firstFrame);
    assert.ok(pose);
    if(firsts.has(project))assert.equal(firsts.get(project),job.firstFrame);
    firsts.set(project,job.firstFrame);
    for(const action of calls.filter(p=>p.source===job.out))assert.deepEqual(action.size,pose.size);
  }
  assert.ok(firsts.size>=2);
});

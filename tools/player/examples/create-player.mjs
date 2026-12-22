import { create, save } from "../edit.mjs";

const [projectDir, name = "Starter"] = process.argv.slice(2);
if (!projectDir) {
  console.error("Usage: node tools/player/examples/create-player.mjs PROJECT_DIR [NAME]");
  process.exit(1);
}

const player = await create({
  name,
  life: 120,
  maxLife: 140,
  mana: 25,
  maxMana: 40,
  hair: 3,
  hairColor: "#1E3C5A",
  inventory: [{ slot: 0, id: 3507, stack: 1, prefix: 0 }],
  armor: [
    { slot: 0, id: 88, stack: 1, prefix: 0 },
    { slot: 10, id: 89, stack: 1, prefix: 0 },
  ],
  buffs: [{ id: 2, time: 900 }],
}, { projectDir });

console.log(JSON.stringify(await save(player), null, 2));

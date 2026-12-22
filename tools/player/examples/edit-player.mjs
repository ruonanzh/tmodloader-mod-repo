import { open, save } from "../edit.mjs";

const [manifestPath, newName] = process.argv.slice(2);
if (!manifestPath || !newName) {
  console.error("Usage: node tools/player/examples/edit-player.mjs MANIFEST NAME");
  process.exit(1);
}

const player = await open(manifestPath);
player.name = newName;
console.log(JSON.stringify(await save(player), null, 2));

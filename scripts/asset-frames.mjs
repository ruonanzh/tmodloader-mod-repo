import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  readPaths,
  vanillaContentDirs,
  vanillaImagePath,
} from "../.pi/lib/game-paths.ts";
import { loaderDotnet } from "../.pi/lib/desktop-dotnet.ts";
import { openTextureReader } from "../tools/player/xnb.mjs";

// These textures use custom draw calls instead of one vertical column.
const customNPC = new Set([564, 565, 576, 577, 594, 657, 668]);
const customProjectile = new Set([908, 957, 962, 963]);

export async function assetFrames(data, tmlDir) {
  const paths = readPaths(join(import.meta.dirname, ".."));
  const gameDir = paths.gameDir ?? join(tmlDir, "..", "Terraria");
  const gameAssembly =
    paths.gameAssembly ??
    join(gameDir, "Terraria.app", "Contents", "Resources", "Terraria.exe");
  const dirs = vanillaContentDirs({
    tmlDir,
    gameDir,
    gameAssembly: existsSync(gameAssembly) ? gameAssembly : undefined,
  });
  const roots = dirs.map((dir) => join(dir, "Images"));
  if (!existsSync(roots[1]))
    throw Error(
      "Configure the Terraria Content directory before exporting frames.",
    );
  const counts = new Map();
  for (const n of data.npcs)
    if (!customNPC.has(n.type)) counts.set("NPC_" + n.type, n.npcFrameCount);
  for (const p of data.projectiles)
    if (![160, 165].includes(p.aiStyle) && !customProjectile.has(p.id))
      counts.set("Projectile_" + p.id, p.projFrames);
  for (const i of data.items) counts.set("Item_" + i.id, i.animationFrameCount);
  const names = new Set(
    roots.filter(existsSync).flatMap((root) => readdirSync(root)),
  );
  // Town NPC variants share the base NPC's animation, not its head icon or portrait.
  const links = readFileSync(
    new URL("../docs/game-data/asset-links.tsv", import.meta.url),
    "utf8",
  );
  for (const line of links.trimEnd().split(/\r?\n/).slice(1)) {
    const [source, targets] = line.split("\t");
    for (const target of targets.split(" ")) {
      if (!/^TownNPCs\/(?!Portraits\/)/.test(target)) continue;
      counts.set(target, counts.get(source));
      names.add(target + ".xnb");
    }
  }
  const reader = openTextureReader(
    process.env.PI_DESKTOP_DOTNET || loaderDotnet(tmlDir),
  );
  const rows = [];
  try {
    for (const file of [...names].sort()) {
      if (!file.endsWith(".xnb")) continue;
      const name = file.slice(0, -4);
      const count = counts.get(name);
      const player =
        /^(Player_Hair(?:Alt)?|Armor_Head|Armor_Legs|Acc_(?:Back|Front|Shoes|Waist|Neck|Shield|Face|Beard|HandsOn|HandsOff|Balloon))_\d+$/.test(
          name,
        );
      if (!player && !(count > 1)) continue;
      const path = vanillaImagePath(dirs, name);
      if (!path) continue;
      const image = await reader.read(path, name);
      const { width, height, rgba } = image;
      if (
        player &&
        ![784, 1118, 1120].includes(height) &&
        !(name.startsWith("Acc_Balloon_") && height === 224)
      )
        continue;
      // DrawAnimationVertical and these two Main.DrawProj cases skip two pixel rows.
      const gap =
        name.startsWith("Item_") || /^Projectile_(602|703)$/.test(name);
      const horizontal = name === "Projectile_836"; // DrawProj uses four columns.
      const stride = player
        ? 56
        : horizontal
          ? height
          : Math.floor(height / count);
      const sample = stride - (gap ? 2 : 0);
      if (sample <= 0) continue;
      const vertical = !player && !horizontal && stride * count === height;
      // A transparent idle frame can hide a perfectly usable accessory.
      for (let y = 0; y < height; y += stride) {
        const h = Math.min(sample, height - y);
        const end = (y + h) * width * 4;
        let pixel = y * width * 4 + 3;
        while (pixel < end && !rgba[pixel]) pixel += 4;
        if (pixel < end) {
          rows.push({
            key: "Images/" + name,
            x: 0,
            y,
            width: horizontal ? width / count : width,
            height: h,
            frameCount: vertical ? count : "",
            frameWidth: vertical ? width : "",
            frameHeight: vertical ? sample : "",
            strideY: vertical ? stride : "",
          });
          break;
        }
      }
    }
  } finally {
    await reader.close();
  }
  return rows;
}

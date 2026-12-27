import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { dirname, join } from "node:path";
import { createHash } from "node:crypto";
import { decodePng } from "../.pi/lib/art-png.ts";
import { readPaths } from "../.pi/lib/game-paths.ts";
import { catalog } from "../.pi/lib/asset-table.ts";
test(
  "Windows assets on build 27049944",
  { skip: process.env.TERRARIA_ASSET_LIVE !== "1" },
  async () => {
    const { default: register } =
      await import("../.pi/extensions/find-game-asset.ts");
    const cwd = process.cwd();
    let tool;
    register({
      registerTool(t) {
        assert(!tool);
        tool = t;
      },
    });
    const hash = (file) =>
      createHash("sha256").update(fs.readFileSync(file)).digest("hex");
    async function call(action, params) {
      const { details, content } = await tool.execute(
        "asset",
        { action, ...params },
        undefined,
        undefined,
        { cwd },
      );
      console.log(JSON.stringify({ action, params, details }));
      if (action === "preview") {
        assert.equal(content[1].type, "image");
        const match = content[0].text.match(
          /!\[Texture comparison\]\((\.preview\/terraria-assets-v1\/[^/\\\s()]+\.png)\)/,
        );
        assert(match, "Provide the preview as a ready-to-use chat image");
        assert(
          content[0].text.includes(
            `\n\n[Open texture comparison](${match[1]})`,
          ),
          "Provide a separate file link when the inline image is unavailable",
        );
        assert.equal(details.preview, join(cwd, decodeURIComponent(match[1])));
        assert.equal(
          dirname(details.preview),
          join(cwd, ".preview", "terraria-assets-v1"),
        );
        assert.equal(
          fs.readFileSync(details.preview).toString("base64"),
          content[1].data,
        );
      }
      return details;
    }
    const { aliases, dimensions } = await catalog(
      cwd,
      readPaths(cwd).gameAssembly,
    );
    assert.equal(dimensions.size, 15145);
    const search = async (query) => (await call("search", { query })).items;

    for (const [query, key] of [
      ["\u8702\u5de2\u80cc\u5305", "Acc_Back_9"],
      ["Fin Wings", "Wings_25"],
      ["\u5f3a\u529b\u624b\u5957", "Accessories/Acc_HandsOn_10"],
      ["Power Glove", "Accessories/Acc_HandsOff_5"],
      ["\u91d1\u51a0", "Armor_Head_26"],
      ["Wooden Chair", "Tiles_15"],
      ["\u7070\u7816\u5899", "Wall_5"],
      ["Regeneration", "Buff_2"],
      ["\u7ed2\u6bdb\u80e1\u841d\u535c", "Mount_Bunny"],
      ["Bunny Mount", "Mount_Bunny"],
      ["\u514b\u82cf\u9c81\u4e4b\u773c", "NPC_Head_Boss_0"],
      ["Guide", "TownNPCs/Guide_Default"],
    ]) {
      const hits = await search(query);
      assert.equal(hits.find(hit => hit.key === "Images/" + key)?.score, 100, query);
    }

    for (const [key, name] of [
      ["Images/Item_113", "\u9b54\u6cd5\u5bfc\u5f39"],
      ["Images/NPC_47", "\u8150\u5316\u5154"],
      ["Images/Projectile_16", "\u9b54\u6cd5\u5bfc\u5f39"],
      ["Images/Item_5456", "\u8611\u83c7\u6cd5\u6756"],
    ]) {
      const hit = (await search(name)).find(item => item.key === key);
      assert.equal(hit?.score, 100, key);
      assert.ok(hit.names.includes(name), key);
    }

    const localized = aliases["Images/Item_2"].find((name) =>
      /\p{Script=Han}/u.test(name),
    );
    assert(localized, "Dirt Block must have a Chinese alias in this build");
    for (const q of [localized, "Dirt Block", "2"])
      assert((await search(q)).some((r) => r.key === "Images/Item_2"));
    const [neck] = await search("Images/Acc_neck_6");
    assert((await call("info", { key: neck.key })).item.caseMismatch);
    assert.equal((await search("Images/Item_1543 (1)")).length, 0);
    const key = "Images/Inventory_Back";
    assert.deepEqual(
      (await search(key)).map((r) => r.source),
      ["vanilla"],
    );
    const rows = [];
    const originals = [];
    for (const source of ["vanilla", "2448259079"]) {
      const [candidate] = (await call("search", { source, query: key })).items;
      assert.equal(candidate.source, source);
      const r = (await call("info", { source, key })).item;
      rows.push(r);
      originals.push(hash(r.path));
      const preview = await call("preview", { source, keys: [key] });
      assert.equal(preview.items[0].key, key);
      assert.equal(preview.items[0].source, source);
      assert(preview.scales.every((s) => s > 1));
      const out = (await call("extract", { source, key })).item;
      assert.equal(out.path, r.path);
      assert.equal(
        dirname(out.png),
        join(cwd, ".preview", "terraria-assets-v1"),
      );
      assert(out.cacheHit);
      assert.equal(out.sha256, hash(out.png));
      assert.deepEqual(out.size, { width: 52, height: 52 });
      if (r.source !== "vanilla") assert.equal(hash(r.path), hash(out.png));
    }
    assert.deepEqual(
      rows.map((r) => hash(r.path)),
      originals,
    );
    const extract = async (key) =>
      (await call("extract", { source: "vanilla", key })).item;
    const glow = await extract("Images/Glow_1");
    assert.deepEqual(
      [...decodePng(fs.readFileSync(glow.png)).rgba.subarray(104, 108)],
      [26, 42, 131, 127],
    );
    assert.equal((await extract("Images/Extra_157")).lost, 3464);
  },
);

import test from "node:test";
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  cpSync,
  readdirSync,
  renameSync,
  symlinkSync,
  unlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readPaths, vanillaContentDir } from "../.pi/lib/game-paths.ts";
import { encodePng } from "../.pi/lib/art-png.ts";
test(
  "Windows assets on build 27049944",
  { skip: process.env.TERRARIA_ASSET_LIVE !== "1" },
  async () => {
    const { default: register } =
      await import("../.pi/extensions/find-game-asset.ts");
    const cwd = mkdtempSync(join(tmpdir(), "asset-fixture-"));
    const gameDir = join(cwd, "game"),
      workshopDir = join(cwd, "105600");
    const tmlDir = join(cwd, "loader");
    const paths = readPaths(process.cwd());
    assert(paths.gameDir && paths.gameAssembly);
    for (const dir of ["tools", ".pi/lib"])
      cpSync(resolve(dir), join(cwd, dir), {
        recursive: true,
        filter: (path) => !/[\\/](obj|bin)$/.test(path),
      });
    writeFileSync(
      join(cwd, ".gamer-agent.local.json"),
      JSON.stringify({
        gameDir,
        tmlDir,
        tmlBuild: "loader-build",
        workshopDir,
        gameAssembly: join(gameDir, "Terraria.exe"),
        gameBuild: paths.gameBuild,
      }),
    );
    const images = "Content/Images";
    mkdirSync(join(gameDir, images), { recursive: true });
    cpSync(paths.gameAssembly, join(gameDir, "Terraria.exe"));
    const key = "Images/Inventory_Back";
    const data = readFileSync(
      join(vanillaContentDir(paths.gameDir, paths.gameAssembly), key + ".xnb"),
    );
    for (const [file, bytes] of Object.entries({
      Bad: data.subarray(0, -3),
      Header: Buffer.alloc(11),
      Inventory_Back: data,
    }))
      writeFileSync(join(gameDir, images, file + ".xnb"), bytes);
    for (const [id, ContentType] of [
      ["1", "ResourcePack"],
      ["2", "World"],
    ]) {
      const dir = join(workshopDir, id);
      mkdirSync(join(dir, images), { recursive: true });
      writeFileSync(
        join(dir, "workshop.json"),
        JSON.stringify({ ContentType }),
      );
      writeFileSync(
        join(dir, "pack.json"),
        JSON.stringify({ Version: { major: 1, minor: 0 } }),
      );
    }
    const file = join(workshopDir, "1", images, "Inventory_Back.png");
    const paint = (value) =>
      writeFileSync(
        file,
        encodePng({
          width: 1,
          height: 1,
          rgba: Buffer.from([value, 1, 1, 255]),
        }),
      );
    paint(100);
    cpSync(file, join(workshopDir, "2", images, "Inventory_Back.png"));
    function digest() {
      const hash = createHash("sha256");
      for (const root of [gameDir, workshopDir])
        for (const entry of readdirSync(root, {
          recursive: true,
          withFileTypes: true,
        }))
          if (entry.isFile())
            hash
              .update(entry.name)
              .update(readFileSync(join(entry.parentPath, entry.name)));
      return hash.digest("hex");
    }
    let tool;
    register({
      registerTool(t) {
        tool = t;
      },
    });
    const call = async (p) =>
      (await tool.execute("", p, undefined, undefined, { cwd })).details;
    {
      // Both catalog and extraction use only the Desktop host without PATH.
      const path = process.env.PATH;
      const isolatedKey = "Images/Probe_" + randomUUID();
      writeFileSync(
        join(gameDir, images, basename(isolatedKey) + ".xnb"),
        data,
      );
      try {
        process.env.PATH = "";
        const result = await call({
          action: "extract",
          source: "vanilla",
          key: isolatedKey,
        });
        assert(result.item.png, JSON.stringify(result));
      } finally {
        process.env.PATH = path;
      }
    }
    const initial = digest();
    const found = await call({ action: "search", query: key });
    assert.equal(found.total, 1);
    assert.equal(found.items[0].source, "vanilla");
    assert.deepEqual(
      Object.keys(found.items[0])
        .filter((k) => found.items[0][k] !== undefined)
        .sort(),
      ["key", "score", "size", "source"],
    );
    const pack = await call({ action: "search", query: key, source: "1" });
    assert.equal(pack.total, 1);
    assert.equal(pack.items[0].source, "1");
    assert.deepEqual(pack.items[0].size, { width: 1, height: 1 });
    assert.equal(
      (await call({ action: "search", query: key, source: "2" })).total,
      0,
    );
    const batch = await call({
      action: "batch",
      keys: ["Images/Bad", "Images/Missing", "Images/Header", key],
    });
    console.log(batch);
    assert.deepEqual([batch.success, batch.failed, batch.missing], [1, 2, 1]);
    assert.equal(
      JSON.parse(readFileSync(batch.manifest)).items.at(-1).key,
      key,
    );
    const extract = async (source) =>
      (await call({ action: "extract", source, key })).item;
    const vanilla = await extract("vanilla"),
      first = await extract("1");
    assert((await extract("1")).cacheHit);
    for (const action of ["info", "extract"]) {
      const single = await call({ action, key });
      assert.ok(!("id" in single.item));
      assert.equal(single.status, "PASS");
      assert.equal(single.item.png, vanilla.png);
      assert.equal(single.item.path, vanilla.path);
      const missing = await call({ action, key: "Images/Missing" });
      assert.equal(missing.status, "FAIL");
      assert.equal(missing.item.missing, "Images/Missing");
      assert(missing.next);
      for (const field of ["items", "success", "missing", "failed"]) {
        assert(!(field in single));
        assert(!(field in missing));
      }
    }
    const broken = await call({
      action: "extract",
      source: "vanilla",
      key: "Images/Bad",
    });
    assert.equal(broken.status, "FAIL");
    assert(broken.item.error && broken.next);
    assert.equal(digest(), initial);
    paint(200);
    const updated = digest();
    assert.notEqual((await extract("1")).png, first.png);
    assert.equal((await extract("vanilla")).png, vanilla.png);
    const preview = () => call({ action: "preview", keys: [key] });
    const partial = await call({
      action: "preview",
      keys: ["Images/Missing", key],
    });
    assert.equal(partial.status, "PARTIAL");
    assert.equal(partial.items[0].missing, "Images/Missing");
    assert.equal(partial.items[1].key, key);
    assert.notEqual(
      partial.preview,
      (await call({ action: "preview", keys: [key, "Images/Missing"] }))
        .preview,
    );
    const packPreview = await call({
      action: "preview",
      source: "1",
      keys: [key],
    });
    assert.equal(packPreview.items[0].source, "1");
    const root = join(cwd, ".preview");
    const cache = join(root, "terraria-assets-v1");
    assert.equal(batch.manifest, join(cache, basename(batch.manifest)));
    assert.equal(vanilla.png, join(cache, basename(vanilla.png)));
    assert.equal(first.png, join(cache, basename(first.png)));
    assert.match(basename(vanilla.png), /^Inventory_Back_[a-f0-9]{8}\.png$/);
    assert.notEqual(vanilla.png, first.png);
    const outside = mkdtempSync(join(tmpdir(), "outside-preview-"));
    for (const link of [root, cache]) {
      renameSync(link, link + ".saved");
      symlinkSync(
        outside,
        link,
        process.platform === "win32" ? "junction" : "dir",
      );
      try {
        await assert.rejects(preview(), /LINK:/);
        await assert.rejects(extract("vanilla"), /LINK:/);
        assert.deepEqual(readdirSync(outside), []);
      } finally {
        unlinkSync(link);
        renameSync(link + ".saved", link);
      }
    }
    const files = readdirSync(cache);
    const { preview: sheet } = await preview();
    assert.equal(sheet, join(cache, basename(sheet)));
    assert.equal((await preview()).preview, sheet);
    assert.deepEqual(
      readdirSync(cache).sort(),
      [...new Set([...files, basename(sheet)])].sort(),
    );
    assert(!existsSync(join(cwd, "your_mods")));
    assert.equal(digest(), updated);
    // Add an override after the base PNG has already been cached.
    const overlay = join(tmlDir, images);
    mkdirSync(overlay, { recursive: true });
    const replacement = join(overlay, "Inventory_Back.xnb");
    cpSync(join(vanillaContentDir(paths.gameDir, paths.gameAssembly), "Images", "Item_264.xnb"), replacement);
    const extra = "Images/OnlyInLoader";
    writeFileSync(join(overlay, "OnlyInLoader.xnb"), data);
    const matches = await call({ action: "search", query: key });
    assert.equal(matches.total, 1);
    assert.deepEqual(matches.items[0].size, { width: 20, height: 12 });
    const selected = await extract("vanilla");
    assert.equal(selected.path, replacement);
    assert.notEqual(selected.png, vanilla.png);
    assert.deepEqual(selected.expected, selected.size);
    assert.equal((await call({ action: "info", key })).item.png, selected.png);
    assert.equal((await call({ action: "search", query: extra })).total, 1);
    const keys = [key, extra];
    const comparison = await call({ action: "preview", keys });
    assert.equal(comparison.success, 2);
    const list = JSON.parse(readFileSync((await call({ action: "batch", keys })).manifest));
    assert.deepEqual(list.items.map(i => i.png), comparison.items.map(i => i.png));
    assert.equal(list.items[0].png, selected.png);
    assert.equal((await extract("1")).path, file);
    unlinkSync(replacement);
    assert.equal((await extract("vanilla")).png, vanilla.png);
    // A missing translation falls back independently of the other language.
    const tables = join(cwd, "docs", "game-data");
    mkdirSync(tables, { recursive: true });
    writeFileSync(join(tables, "items.tsv"), "id\tkey\ten\tzh\r\n264\tGoldCrown\tTest Crown\t\r\n");
    writeFileSync(join(gameDir, images, "Item_264.xnb"), data);
    const crown = await call({ action: "search", query: "Test Crown" });
    assert.deepEqual(crown.items[0].names, ["GoldCrown", "Test Crown", "\u91d1\u51a0"]);
    // Workshop sheets can use a different layout from the vanilla texture.
    const hair = "Images/Player_Hair_87";
    const hairPath = join(workshopDir, "1", "Content", hair + ".png");
    const frame = () => call({ action: "preview", source: "1", keys: [hair], singleFrame: true });
    writeFileSync(join(tables, "asset-frames.tsv"), "key\tx\ty\twidth\theight\r\n" + hair + "\t0\t0\t40\t56\r\n");
    for (const height of [784, 1568]) {
      writeFileSync(hairPath, encodePng({width:40,height,rgba:Buffer.alloc(40*height*4,255)}));
      const result = await frame();
      assert.equal(result.status,"PASS");
      assert.deepEqual(result.items[0].previewRect, height === 784 ? [0,0,40,56] : undefined);
    }
    unlinkSync(join(tables, "asset-frames.tsv"));
    assert.equal((await frame()).items[0].previewRect,undefined);
    console.log({ initial, updated, cwd });
  },
);

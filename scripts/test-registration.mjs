import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join, delimiter } from "node:path";

const bun = (process.env.PATH || "")
  .split(delimiter)
  .flatMap((p) => [
    join(p, "bun.exe"),
    join(p, "node_modules/bun/bin/bun.exe"),
    join(p, "bun"),
  ])
  .find(existsSync);

test("Agent Host extension imports stay reloadable", () => {
  execFileSync(bun, ["scripts/check-extension-imports.mjs"]);
});

test("fresh extension inventory, skill metadata and editor identity", () => {
  const names = readdirSync(".pi/extensions")
    .filter((f) => f.endsWith(".ts"))
    .flatMap((f) =>
      JSON.parse(
        execFileSync(bun, ["scripts/dev-harness.mjs", ".pi/extensions/" + f], {
          encoding: "utf8",
          windowsHide: true,
        }),
      ),
    );
  assert.deepEqual(names.sort(), [
    "check_game_paths",
    "check_runtime",
    "find_game_asset",
    "generate_2d_asset",
    "inspect_game_api",
    "inspect_game_code",
    "install_mod",
    "install_runtime",
    "preview_2d_asset",
    "process_2d_asset",
    "set_game_dir",
    "try_set_game_dir",
    "validate_mod",
    "view_world",
  ]);
  const skills = readdirSync(".pi/skills").sort();
  assert.deepEqual(skills, [
    "2d-animation",
    "2d-art",
    "2d-drawing",
    "2d-equipment",
    "2d-furniture",
    "2d-hair",
    "2d-icon",
    "2d-item",
    "2d-mount",
    "2d-npc",
    "2d-player-skin",
    "2d-projectile",
    "2d-sheet",
    "2d-static",
    "2d-tile",
    "2d-town-npc",
    "audio",
    "biome",
    "boss",
    "buff",
    "config",
    "fishing",
    "game-inspector",
    "headless-test",
    "how-to-speak",
    "item",
    "localization",
    "loot",
    "mod-creator",
    "mod-installer",
    "mod-page",
    "mount",
    "multiplayer",
    "npc",
    "plant",
    "player",
    "player-preset",
    "prefix",
    "projectile",
    "recipe",
    "setup-workspace",
    "summon",
    "tile",
    "town-npc",
    "tree",
    "ui",
    "visual-effects",
    "world",
    "world-edit",
    "world-generation",
  ]);
  for (const name of skills)
    assert.ok(
      readFileSync(".pi/skills/" + name + "/SKILL.md", "utf8").includes(
        "name: " + name,
      ),
    );
  assert.deepEqual(readdirSync("editors").sort(), [
    "terraria_mod_page",
    "world_editor",
  ]);
});

test("the world editor uses a registered project apply command and local scripts", async () => {
  const directory = join("editors", "world_editor");
  const registration = JSON.parse(
    readFileSync(join(directory, ".editor.tool.json"), "utf8"),
  );
  assert.equal(registration.apiVersion, 1);
  assert.equal(registration.id, "world_editor");
  assert.equal(registration.mode, "edit");
  const { default: register } = await import("../.pi/extensions/world-edit.ts");
  const commands = new Map();
  register({ registerCommand: (name, command) => commands.set(name, command) });
  assert.equal(registration.applyCommand, "apply-world-edit");
  assert.equal(typeof commands.get(registration.applyCommand)?.handler, "function");
  assert.equal(registration.readScope, "mod");
  assert.deepEqual(registration.match, ["your_mods/*/world/project.world.json", "your_mods/*/worlds/*/project.world.json"]);

  const html = readFileSync(join(directory, registration.entry), "utf8");
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  assert.ok(scripts.length > 0, "the editor entry must load its scripts");
  for (const [, attributes, body] of scripts) {
    const source = /(?:^|\s)src\s*=\s*["']([^"']+)["']/i.exec(attributes)?.[1];
    assert.match(
      source ?? "",
      /^(?:[\w-]+\/)*[\w.-]+\.js$/,
      "script must have a local source",
    );
    assert.equal(body.trim(), "", "the editor entry must avoid inline scripts");
    assert.ok(existsSync(join(directory, source)), source);
    assert.doesNotMatch(
      readFileSync(join(directory, source), "utf8"),
      /editor:pickImage\b/,
      source,
    );
  }
});

const skill = (name) =>
  readFileSync(join(".pi/skills", name, "SKILL.md"), "utf8");

test("player-facing guidance names defaults, destructive changes and read-only fallbacks", () => {
  const text = skill("how-to-speak");
  assert.match(text, /name every default/i);
  assert.match(text, /what will be lost/i);
  assert.match(text, /Game Helper[\s\S]*answer in text/i);
  assert.match(text, /tool failure from mod failure/i);
  assert.match(text, /build number/i);
});

test("setup checks paths before the selected runtime and rechecks after guidance", () => {
  const text = skill("setup-workspace");
  assert.match(
    text,
    /try_set_game_dir[\s\S]*set_game_dir[\s\S]*check_game_paths[\s\S]*check_runtime[\s\S]*install_runtime[\s\S]*check_runtime/,
  );
  assert.match(text, /wait for each result before starting the next check/i);
  assert.match(text, /game tables and project\s+files offline/i);
  assert.match(text, /For game textures, complete steps 1 to 3/i);
  assert.match(text, /path, build or prerequisite change/i);
  assert.doesNotMatch(skill("mod-creator"), /Use the recorded installation\. If its path is missing/i);
  assert.match(text, /target=tml[\s\S]*target=code/);
  assert.match(text, /does not download an SDK/);
  assert.doesNotMatch(text, /Use a working \.NET SDK/);
  assert.match(skill("mod-creator"), /game-inspector\/SKILL\.md/);
  assert.match(text, /105600/);
  assert.match(text, /1281930/);
  assert.match(text, /Terraria Content/);
  assert.match(skill("mod-page"), /required tModLoader version and how to disable/);
  assert.doesNotMatch(text, /`pack`/);
});

test("creation separates questions, proposals, implementation and game evidence", () => {
  const text = skill("mod-creator");
  assert.match(text, /which cause remains unconfirmed/i);
  assert.match(text, /Before confirmation,.*proposal page.*save copies of the player.s original images/is);
  assert.match(text, /confirmation before creating or modifying artwork/i);
  assert.match(skill("2d-art"), /Do not draw or generate reference images/i);
  assert.match(skill("mod-page"), /Do not create artwork or animations for the proposal/i);
  assert.match(
    text,
    /Until confirmation, prohibit paid generation, implementation, writes to `src\/`, and installation/i,
  );
  assert.match(text, /run `validate_mod` again/i);
  assert.match(text, /save and load paths/i);
  assert.doesNotMatch(text, /recipe 7|recipes\.json|run\.ts \S+ world/);
  assert.match(text, /approved headless tests[\s\S]*\.\.\/headless-test\/SKILL\.md/i);
  assert.match(text, /do not ask for test approval[\s\S]*do not read that skill/i);
  assert.doesNotMatch(text, /reference\/effect-tests|tools\/headless-test/);
  assert.doesNotMatch(text, /for gameplay code, test in tModLoader/i);
  assert.doesNotMatch(text, /resource_pack|pack\/pack\.json/);
});

test("only the tModLoader project is advertised and shipped", () => {
  const config = JSON.parse(readFileSync("mod-repo.json", "utf8"));
  assert.equal(config.modType, "tmodloader");
  assert.equal(config.game.steamAppId, "1281930");
  assert.equal(config.terraria.steamAppId, "105600");
  assert.deepEqual(config.artifacts, { tml: "src/<name>/build.txt" });
  assert.deepEqual(
    readdirSync("reference/example_mod", { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name),
    ["clay_recipe"],
  );
});

test("installation examples use the bound project without a separate action", () => {
  const text = skill("mod-installer");
  const examples = [...text.matchAll(/^\x60install_mod\x60\s*\x60{3}json\r?\n([\s\S]*?)\x60{3}/gm)];
  assert.ok(examples.length > 0);
  for (const [, json] of examples) {
    const args = JSON.parse(json);
    assert.deepEqual(Object.keys(args), ["modDir"]);
    assert.match(args.modDir, /^your_mods\/[^/]+$/);
  }
  for (const doc of [text, skill("how-to-speak"), readFileSync("AGENTS.md", "utf8")])
    assert.doesNotMatch(doc, /uninstall|remove a package|action=install/i);
});

test("installation guidance separates automatic filename selection from internal renaming", () => {
  const text = skill("mod-installer");
  assert.match(text, /_pimod1\.tmod/);
  assert.match(text, /internal name/i);
  assert.match(text, /preset-name\.txt/);
  assert.match(text, /validate_mod[\s\S]*install_mod/);
  assert.match(text, /launch log/i);
});

test("skills do not direct players to another game's loader or maintainer scripts", () => {
  for (const name of readdirSync(".pi/skills"))
    assert.doesNotMatch(
      skill(name),
      /GDPatch|RitsuLib|AOTA|Godot|node scripts\//i,
    );
});

test("registered tools expose English discovery hints and name their own workflow steps", async () => {
  const issues = [];
  for (const file of readdirSync(".pi/extensions").filter((f) =>
    f.endsWith(".ts"),
  )) {
    const { default: register } = await import("../.pi/extensions/" + file);
    register({
      registerCommand() {},
      registerTool(tool) {
        if (!tool.promptSnippet?.trim())
          issues.push(tool.name + " missing snippet");
        if (
          !tool.promptGuidelines?.length ||
          !tool.promptGuidelines.every((s) => s.includes(tool.name))
        )
          issues.push(tool.name + " missing named usage guidance");
        const text = [
          tool.description,
          tool.promptSnippet,
          ...(tool.promptGuidelines ?? []),
        ].join(" ");
        assert.doesNotMatch(text, /GDPatch|RitsuLib|AOTA|Godot/i);
      },
    });
  }
  assert.deepEqual(issues, []);
});

test("asset replies distinguish evidence, source paths and preview targets", () => {
  const reply = skill("how-to-speak");
  assert.match(reply, /%20.*%28.*%29.*%23.*%25/);
  assert.match(reply, /pixel differences/i);
  assert.match(reply, /numeric build/i);
  assert.match(reply, /fallback behavior/i);
  assert.match(skill("mod-creator"), /tableKey/);
});

test("gameplay guides keep runtime checks conditional on player approval", () => {
  for (const name of ["2d-item", "2d-animation", "2d-sheet", "2d-mount", "2d-equipment"]) {
    assert.match(skill(name), /approved game client tests/i, name);
  }
  assert.match(skill("multiplayer"), /approved multiplayer tests/i);
  assert.match(skill("town-npc"), /approved tests/i);
  assert.doesNotMatch(skill("mod-installer"), /repeat any checks affected by the name change/i);
  assert.match(readFileSync("docs/INDEX.md", "utf8"), /skills\/headless-test\/SKILL\.md/);
  assert.match(readFileSync("tools/headless-test/README.md", "utf8"), /player explicitly requests or approves/i);
});

test("coding examples identify the tool directly above its arguments", () => {
  for (const name of readdirSync(".pi/skills")) {
    if (name.startsWith("2d-")) continue;
    const text = skill(name);
    for (const match of text.matchAll(/^```json\r?\n([\s\S]*?)\r?\n```/gm)) {
      const label = text.slice(0, match.index).trimEnd().split(/\r?\n/).at(-1);
      assert.match(label, /^`[a-z_0-9]+`$/, name);
      JSON.parse(match[1]);
    }
  }
});

test("headless tests require separate approval and centralize the gameplay examples", () => {
  const creator = skill("mod-creator");
  const scripts = new Set();
  for (const name of [
    "audio", "loot", "boss", "npc", "plant", "player", "projectile", "tile", "town-npc", "tree", "ui",
    "world", "world-generation", "buff", "item", "localization", "recipe",
    "summon", "mount", "biome", "prefix", "fishing", "visual-effects", "config",
  ]) {
    assert.ok(creator.includes(`(../${name}/SKILL.md)`), name);
    assert.doesNotMatch(skill(name), /reference\/effect-tests|tools\/headless-test|I(Effect|World)Test/, name);
  }
  const guide = skill("headless-test");
  assert.match(creator, /headless, game client or multiplayer tests only when the player\s+explicitly requests or approves/i);
  assert.match(creator, /approval of the mod design does not authorize these tests/i);
  assert.match(guide, /approval of the mod design does not authorize headless tests/i);
  assert.match(guide, /only write or run headless tests if the player explicitly requests or approves/i);
  assert.match(guide, /repeat the affected tests/i);
  assert.match(guide, /Never copy player saves/i);
  const links = guide.matchAll(/\(\.\.\/\.\.\/\.\.\/reference\/effect-tests\/([\w/-]+\.cs)\)/g);
  for (const [, file] of links) {
    scripts.add(file);
    const code = readFileSync(join("reference/effect-tests", file), "utf8");
    const testName = basename(file, ".cs").replaceAll("-", "") + "Test";
    assert.match(code, new RegExp(`class\\s+${testName}\\s*:\\s*I(Effect|World)Test\\b`, "i"), file);
  }
  for (const file of readdirSync("reference/effect-tests", { recursive: true }))
    if (file.endsWith(".cs")) assert.ok(scripts.has(file.replaceAll("\\", "/")), file);
});

test("gameplay examples cover state transitions and combined behavior", () => {
  for (const [guide, example] of Object.entries({
    player: "state", tile: "placement", biome: "activation",
    item: "armor-set", projectile: "homing", npc: "conditional-loot",
    boss: "phase", "town-npc": "shop", world: "event",
  })) {
    const file = `reference/effect-tests/${guide}/${example}.cs`;
    assert.ok(skill("headless-test").includes(file), file);
    const code = readFileSync(file, "utf8");
    assert.match(code, guide === "tile" ? /: IWorldTest/ : /: IEffectTest/);
  }
});

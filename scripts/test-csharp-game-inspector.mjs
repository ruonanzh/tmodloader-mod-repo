import assert from "node:assert/strict";
import test from "node:test";
import { existsSync } from "node:fs";
import { copyFile, cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { homedir, tmpdir } from "node:os";
import registerApi from "../.pi/extensions/inspect-game-api.ts";
import registerCode from "../.pi/extensions/inspect-game-code.ts";
import { readPaths } from "../.pi/lib/game-paths.ts";

import { runManaged, smokeProbe } from "../.pi/lib/probe.ts";
import {
  invalidProbeFile,
  probeFiles,
} from "../vendor/csharp-game-inspector/lib/probe.ts";
import { loadConfig } from "../vendor/csharp-game-inspector/lib/decompile.ts";
test("the probe receives the type metadata flag without inheriting shell options", async () => {
  const { stdout } = await runManaged(
    process.execPath,
    [
      "-e",
      "console.log(JSON.stringify([process.env.CSHARP_GAME_INSPECTOR_TYPE_INFO, process.env.UNRELATED_OPTION]))",
    ],
    {
      timeoutMs: 15000,
      env: { CSHARP_GAME_INSPECTOR_TYPE_INFO: "1", UNRELATED_OPTION: "omit" },
    },
  );
  assert.deepEqual(JSON.parse(stdout), ["1", null]);
});

const root = process.cwd();
const tools = {};
for (const register of [registerApi, registerCode])
  register({ registerTool: (tool) => (tools[tool.name] = tool) });
const api = tools.inspect_game_api;
const code = tools.inspect_game_code;
const query = async (tool, args, cwd = root) =>
  (await tool.execute("check", args, undefined, undefined, { cwd })).content[0]
    .text;
test("tModLoader registers both C# inspection tools and the shared skill", () => {
  assert.deepEqual(Object.keys(tools), [
    "inspect_game_api",
    "inspect_game_code",
  ]);
  for (const tool of [api, code])
    assert.equal(tool.outputSchema?.type, "object", tool.name);
  assert.ok((api.parameters.properties ?? api.parameters).dll);
  assert.ok((api.parameters.properties ?? api.parameters).targetDll);
  assert.ok((code.parameters.properties ?? code.parameters).force);
  assert.ok(existsSync(".pi/skills/game-inspector/SKILL.md"));
});
test("tModLoader is the default scan with explicit engine and hook sources", async (t) => {
  const { createSelector } = await import("../.pi/lib/api-sources.ts");
  const selectSources = (...args) => createSelector()(...args);
  const cwd = await mkdtemp(join(tmpdir(), "tml sources "));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const game = join(cwd, "Game");
  const dir = join(game, "Libraries", "FNA", "1.0.0");
  await mkdir(dir, { recursive: true });
  const file = join(game, "tModLoader.dll");
  await writeFile(file, "fixture");
  await writeFile(join(dir, "FNA.dll"), "fixture");
  const stale = join(game, "Libraries", "FNA", "0.9.0");
  await mkdir(stale, { recursive: true });
  await writeFile(join(stale, "FNA.dll"), "fixture");
  await writeFile(
    join(game, "tModLoader.deps.json"),
    JSON.stringify({
      runtimeTarget: { name: "fixture" },
      targets: { fixture: { "FNA/1.0.0": { runtime: { "FNA.dll": {} } } } },
    }),
  );
  assert.equal(selectSources(cwd, {}, "scan").sources.length, 0);
  await writeFile(
    join(cwd, ".gamer-agent.local.json"),
    JSON.stringify({ tmlDir: game, tmlAssembly: file }),
  );
  const selection = selectSources(cwd, {}, "scan");
  assert.deepEqual(
    selection.sources.map((x) => x.dllPath),
    [file],
  );
  assert.deepEqual(selection.resolverDirectories, [dir]);
  for (const dll of ["tModLoader", "tModLoader.dll"])
    assert.equal(selectSources(cwd, { dll }, "scan").sources[0].dllPath, file);
  for (const dll of ["unknown", "../Game/tModLoader.dll", "Terraria.exe", "*"])
    assert.throws(() => selectSources(cwd, { dll }, "scan"), /INVALID_ARGS/);
  assert.equal(
    selectSources(cwd, { targetDll: "FNA" }, "definition").sources[0].dllPath,
    join(dir, "FNA.dll"),
  );
  const all = selectSources(cwd, { dll: "all" }, "scan");
  assert.equal(all.requested, 4);
  assert.equal(all.sources.length, 2);
  assert.ok(all.notes.some((s) => s.includes("ReLogic")));
  assert.equal(selectSources(cwd, { dll: "hooks" }, "scan").sources.length, 0);
  assert.equal(selectSources(cwd, { dll: "engine" }, "scan").requested, 2);
});
const runtime = process.env.PI_DESKTOP_DOTNET;
const installed = readPaths(root).tmlAssembly;
const live = runtime && installed ? test : test.skip;
live("registered API reads tModLoader and follows JSON offsets", async () => {
  const args = { action: "search", target: "ModifyTooltips", limit: 1 };
  const result = await api.execute("check", args, undefined, undefined, {
    cwd: root,
  });
  const first = result.content[0].text;
  const direct = JSON.parse(first.match(/^# Page: (.+)$/m)[1]);
  const data = result.structuredContent;
  assert.equal(data?.action, args.action);
  assert.equal(data.status, "PASS");
  assert.equal(data.rows.length, 1);
  const page = data.page ?? data.pages[0];
  for (const [key, value] of Object.entries(direct))
    assert.equal(page[key], value);
  assert.equal(page.next_offset, 1);
  const second = await query(api, {
    ...args,
    offset: page.next_offset,
  });
  assert.ok(second.includes('"offset":1'));
  assert.ok(first.includes("tModLoader"));
});

test("the pinned release and dump settings require no local probe build", () => {
  assert.equal(invalidProbeFile(root), undefined);
  assert.deepEqual(loadConfig(root).dump.assemblies, ["tModLoader"]);
  assert.ok(!existsSync("tools/api-probe/api-probe.csproj"));
});

async function fixture(t) {
  const cwd = await mkdtemp(join(tmpdir(), "tml inspector "));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  for (const path of [
    "vendor/csharp-game-inspector/revision.json",
    ".pi/lib/decompile.json",
    ...probeFiles.map((file) => "tools/api-probe/" + file),
  ])
    await cp(path, join(cwd, path));
  return cwd;
}

test("missing and damaged probes fail before runtime lookup", async (t) => {
  const cwd = await fixture(t);
  for (const name of probeFiles) {
    const file = join(cwd, "tools/api-probe", name);
    await rm(file);
    await assert.rejects(smokeProbe(cwd), /PROBE_INVALID/);
    await writeFile(file, "damaged");
    const result = await api.execute(
      "check",
      { action: "search", target: "ApiProbe" },
      undefined,
      undefined,
      { cwd },
    );
    assert.equal(result.details.reason, "PROBE_INVALID");
    assert.match(result.content[0].text, /^FAIL:/);
    assert.equal(result.structuredContent?.status, "FAIL");
    assert.equal(result.structuredContent.action, "search");
    await copyFile(join("tools/api-probe", name), file);
    assert.equal(invalidProbeFile(cwd), undefined);
  }
});

test("missing host runtime does not fall back to a shell SDK", async (t) => {
  const old = process.env.PI_DESKTOP_DOTNET;
  t.after(() => {
    if (old === undefined) delete process.env.PI_DESKTOP_DOTNET;
    else process.env.PI_DESKTOP_DOTNET = old;
  });
  for (const path of ["", "relative/dotnet"]) {
    process.env.PI_DESKTOP_DOTNET = path;
    const result = await api.execute(
      "check",
      { action: "search", target: "ApiProbe" },
      undefined,
      undefined,
      { cwd: root },
    );
    assert.equal(result.details.reason, "NO_DOTNET");
  }
});

test(
  "offline fixture supports cold and warm dumps and detects a changed DLL",
  { skip: !runtime },
  async (t) => {
    const cwd = await fixture(t);
    const old = process.env.DECOMPILED_ROOT;
    const cache = join(
      homedir(),
      ".gamer-agent-pi",
      "decompiled",
      "tmodloader-mod-repo",
    );
    await mkdir(cache, { recursive: true });
    const isolated = await mkdtemp(join(cache, "tml-inspector-"));
    process.env.DECOMPILED_ROOT = isolated;
    t.after(async () => {
      if (old === undefined) delete process.env.DECOMPILED_ROOT;
      else process.env.DECOMPILED_ROOT = old;
      await rm(isolated, { recursive: true, force: true });
    });
    await smokeProbe(cwd);
    const run = (args) => query(code, args, cwd);
    assert.ok(
      (
        await query(api, { action: "search", target: "ApiProbe" }, cwd)
      ).includes("try_set_game_dir"),
    );
    const game = join(cwd, "Game");
    const file = join(game, "tModLoader.dll");
    await mkdir(game);
    await copyFile("tools/api-probe/api-probe.dll", file);
    await writeFile(
      join(cwd, ".gamer-agent.local.json"),
      JSON.stringify({ tmlDir: game, tmlAssembly: file }),
    );
    const args = { action: "search", target: "ApiProbe" };
    const partial = await query(api, { ...args, dll: "all" }, cwd);
    assert.ok(partial.includes("PARTIAL:") && partial.includes("ReLogic"));
    assert.ok((await query(api, args, cwd)).startsWith("PASS:"));
    assert.ok((await run({ action: "dump" })).startsWith("PASS:"));
    assert.ok((await run({ action: "status" })).includes("current"));
    assert.match(await run({ action: "status" }), /dotnet 10\b/);
    assert.ok((await run(args)).includes("ApiProbe.cs"));
    for (const action of ["type", "body"]) {
      const result = await run({
        action,
        target: "ApiProbe",
        ...(action === "body" ? { member: "Main" } : {}),
        limit: 5,
      });
      assert.ok(
        result.includes("# Page:") && result.includes("ApiProbe.cs"),
        action,
      );
    }
    await writeFile(file, "broken");
    assert.ok((await run({ action: "status" })).includes("stale"));
  },
);

live(
  "nested types, overloads, ambiguity and literal searches use the installed game",
  async () => {
    for (const target of [
      "Terraria.Player.HurtInfo",
      "Terraria.Player+HurtInfo",
    ])
      assert.ok(
        (await query(api, { action: "members", target })).startsWith("PASS:"),
      );
    assert.ok(
      (
        await query(api, {
          action: "members",
          target: "Terraria.ModLoader.ModType",
        })
      ).includes("Ambiguous"),
    );
    const overloads = await query(api, {
      action: "search",
      target: "Item.NewItem",
    });
    assert.ok(
      new Set(
        overloads
          .split("\n")
          .filter((line) => line.includes("Terraria.Item.NewItem(")),
      ).size > 1,
    );
    const strings = await query(api, {
      action: "strings",
      target: "tModLoader",
      limit: 600,
    });
    assert.ok(
      strings.includes("# Page:") && Buffer.byteLength(strings) <= 49152,
    );
  },
);

live(
  "ItemLoader.UpdateInventory agrees with UpdateEquips in both call directions",
  async () => {
    const method = {
      target: "Terraria.ModLoader.ItemLoader",
      member: "UpdateInventory",
    };
    for (const action of ["decompile", "il"]) {
      const text = await query(api, { action, ...method });
      assert.ok(text.startsWith("PASS:") && text.includes(method.member));
      if (action === "il") assert.ok(text.includes("IL_"));
    }
    const callers = await inspect({
      action: "references",
      ...method,
      access: "call",
    });
    const callees = await query(api, {
      action: "callees",
      target: "Terraria.Player",
      member: "UpdateEquips",
    });
    const caller = callers.structuredContent.rows.find((row) =>
      row.caller.includes("Terraria.Player.UpdateEquips("),
    );
    assert.equal(
      caller.caller,
      "System.Void Terraria.Player.UpdateEquips(System.Int32 i)",
    );
    assert.equal(
      caller.target,
      "METHOD System.Void Terraria.ModLoader.ItemLoader.UpdateInventory(Terraria.Item item, Terraria.Player player)",
    );
    for (const signature of [caller.caller, caller.target])
      assert.ok(callers.content[0].text.includes(signature));
    assert.ok(
      callees.includes("Terraria.ModLoader.ItemLoader.UpdateInventory"),
    );
  },
);

live(
  "explicit dependency scans and cross-assembly relationships use installed Libraries",
  async () => {
    const derived = await query(api, {
      action: "derived",
      target: "Microsoft.Xna.Framework.Game",
      targetDll: "FNA",
      dll: "game",
    });
    assert.ok(derived.startsWith("PASS:") && derived.includes("Terraria.Main"));
    const hooks = await query(api, {
      action: "search",
      target: "On_Player",
      dll: "hooks",
      limit: 1,
    });
    assert.ok(hooks.includes("TerrariaHooks"));
    const engine = await query(api, {
      action: "members",
      target: "Microsoft.Xna.Framework.Vector2",
      dll: "engine",
    });
    assert.ok(engine.includes("FNA"));
  },
);

test("the source cache cannot add an undeclared DLL", async (t) => {
  const cwd = await fixture(t);
  await assert.rejects(
    query(code, { action: "dump", assemblies: "other.dll" }, cwd),
    /INVALID_ARGS/,
  );
});

const inspect = (args) =>
  api.execute("check", args, undefined, undefined, { cwd: root });
test("target omission is allowed only for search and strings", async () => {
  const schema = api.parameters;
  assert.ok(
    schema.properties
      ? schema.properties.target && !schema.required?.includes("target")
      : schema.target.kind === "Optional",
  );
  for (const action of [
    "members",
    "decompile",
    "il",
    "references",
    "callees",
    "derived",
  ])
    await assert.rejects(inspect({ action }), /INVALID_ARGS: target/);
});

for (const action of ["search", "strings"])
  live(action + " uses a shared limit across four assemblies", async () => {
    const browse = async (limit, dll = "all", offset = 0) =>
      (await inspect({ action, limit, dll, offset })).structuredContent;
    const { pages, rows } = await browse(8);
    assert.deepEqual(
      pages.map((p) => p.returned),
      [2, 2, 2, 2],
    );
    assert.equal(rows.length, 8);
    const small = await browse(1);
    assert.equal(small.rows.length, 1);
    const deferred = small.pages.find(
      (p) => p.returned === 0 && p.next_offset === 0,
    );
    assert.ok(deferred);
    const next = await browse(1, deferred.dll, deferred.next_offset);
    assert.equal(next.rows.length, 1);
    assert.deepEqual(
      next.rows[0],
      rows.find((row) => row.dll === deferred.dll),
    );
  });

live("derived resolves the global type FileOriginChecker", async () => {
  const { structuredContent: data } = await inspect({
    action: "derived",
    target: "FileOriginChecker",
  });
  assert.equal(data.status, "PASS");
  assert.deepEqual(data.definitions, ["tModLoader"]);
  assert.equal(data.page.next_offset, null);
});

live(
  "property signatures agree in search, members and direct text",
  async () => {
    for (const [type, props] of Object.entries({
      "Terraria.Item": {
        Name: "get;",
        Variant: "get; private set;",
        ModItem: "get; internal set;",
      },
      "Terraria.Condition": { Description: "get; init;" },
      "Terraria.ModLoader.Mod": { PreJITFilter: "get; protected set;" },
      "Terraria.ModLoader.AbstractNPCShop": { NpcType: "get; private init;" },
    })) {
      const members = await inspect({
        action: "members",
        target: type,
        limit: 2000,
      });
      for (const [name, access] of Object.entries(props)) {
        const target = type + "." + name;
        const search = await inspect({ action: "search", target });
        const signatures = [search, members].map((result) => {
          const row = result.structuredContent.rows.find(
            (r) => r.type === type && r.name === name && r.kind === "property",
          );
          assert.ok(
            row?.signature.endsWith(target + " { " + access + " }"),
            row?.signature ?? target,
          );
          assert.ok(result.content[0].text.includes(row.signature));
          return row.signature;
        });
        assert.equal(signatures[0], signatures[1]);
      }
    }
  },
);

for (const [type, name] of [
  ["Terraria.ModLoader.ModItem", "ModItem"],
  ["Terraria.Player.HurtInfo", "HurtInfo"],
])
  live("search type names preserve " + type, async () => {
    const result = await inspect({ action: "search", target: type });
    assert.ok(result.content[0].text.split("\n").includes("TYPE  " + type));
    const row = result.structuredContent.rows.find(
      (r) => r.kind === "type" && r.type === type,
    );
    assert.equal(row?.name, name);
  });

live("search member names still identify the method", async () => {
  const type = "Terraria.ModLoader.ModItem";
  const target = type + ".ModifyTooltips";
  const result = await inspect({ action: "search", target });
  const [row] = result.structuredContent.rows;
  assert.equal(row.kind, "method");
  assert.equal(row.type, type);
  assert.equal(row.name, "ModifyTooltips");
});

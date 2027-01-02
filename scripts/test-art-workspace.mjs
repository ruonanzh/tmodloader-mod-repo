import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

const cwd = resolve(import.meta.dirname, "..");
const sdkFile = resolve(
  cwd,
  "../pi-desktop/node_modules/@earendil-works/pi-coding-agent/dist/index.js",
);

test("the trusted workspace exposes direct art tools without loading project art delegates", async (t) => {
  if (!existsSync(sdkFile))
    return t.skip(
      "Install the sibling pi-desktop dependencies for the SDK check.",
    );
  const sdk = await import(pathToFileURL(sdkFile).href);
  const agentDir = await mkdtemp(join(tmpdir(), "terraria-art-session-"));
  t.after(() => rm(agentDir, { recursive: true, force: true }));
  const modelRuntime = await sdk.ModelRuntime.create({
    authPath: join(agentDir, "auth.json"),
    modelsPath: null,
    refreshOnCreate: false,
  });
  const settingsManager = sdk.SettingsManager.create(cwd, agentDir, {
    projectTrusted: true,
  });
  const services = await sdk.createAgentSessionServices({
    cwd,
    agentDir,
    modelRuntime,
    settingsManager,
  });
  assert.deepEqual(services.resourceLoader.getExtensions().errors, []);
  const { session } = await sdk.createAgentSessionFromServices({
    services,
    sessionManager: sdk.SessionManager.inMemory(cwd),
  });
  try {
    await session.bindExtensions({ mode: "rpc" });
    const names = session.getActiveToolNames();
    assert(names.includes("generate_2d_asset"));
    assert(!names.includes("generate_concept_art"));
    const definitions = session.getAllTools();
    const referenceParams = definitions.find(
      (tool) => tool.name === "generate_2d_asset",
    ).parameters.properties;
    assert.equal(referenceParams.playerRef.type, "string");
    assert.equal(Object.hasOwn(referenceParams, "identity"), false);
    assert.deepEqual(
      referenceParams.type.anyOf.map((v) => v.const),
      ["image", "item", "animated_item", "food", "furniture", "block", "grass", "wall", "first_frame", "video"],
    );
    assert.deepEqual(
      referenceParams.action.anyOf.map((v) => v.const),
      ["generate", "finish", "resume"],
    );
    assert.equal("framing" in referenceParams, false);
    assert.ok(!Object.hasOwn(referenceParams, "preview"));
    const local = definitions.find(
      (t) => t.name === "process_2d_asset",
    ).parameters;
    assert.deepEqual(
      local.properties.action.anyOf.map((v) => v.const),
      ["recolor", "pixelate", "outline", "animate"],
    );
    assert.deepEqual(local.properties.outline.anyOf.map(v => v.const), ["adaptive", "uniform"]);
    assert.deepEqual(local.required, ["action", "source", "out"]);
    assert.equal(local.properties.source.type, "string");
    assert.equal(local.properties.key.type, "string");
    assert.equal(local.properties.trim.type, "boolean");
    assert.ok(!local.properties.tileSize && !local.properties.states);
    const preview = definitions.find(t => t.name === "preview_2d_asset").parameters;
    assert.deepEqual(preview.required, ["type", "source"]);
    assert.deepEqual(Object.keys(preview.properties).sort(), ["actions", "appearance", "bodyFrame", "compareKey", "direction", "duration", "frame", "frames", "grid", "heightBoost", "itemId", "key", "layoutKey", "onGround", "out", "playerYOffsets", "source", "states", "tileSize", "type", "xOffset", "yOffset"]);
    assert.deepEqual(preview.properties.direction.anyOf.map(v => v.const), ["PlaceLeft", "PlaceRight"]);
    assert.equal(preview.properties.itemId.type, "integer");
    assert.equal(preview.properties.onGround.type, "boolean");
    assert.equal(preview.properties.layoutKey.type, "string");
    assert.deepEqual(preview.properties.type.anyOf.map(v=>v.const), ["image","item","animated_item","animation","food","furniture","block","grass","wall","wearable","mount"]);
    for (const props of [referenceParams,preview.properties]) {
      assert.ok(props.tileSize && props.states);
    }
    assert.ok(!Object.hasOwn(local.properties, "preview"));
    assert.deepEqual(local.properties.type.anyOf.map(v => v.const), ["image", "item", "animated_item", "food", "furniture", "block", "grass", "wall", "video"]);
    const [file, outfit, mount] = preview.properties.source.anyOf;
    assert.deepEqual(Object.keys(mount.properties).sort(), ["back","backExtra","front","frontExtra"]);
    assert.equal(file.type, "string");
    const { player, ...slots } = outfit.properties;
    assert.deepEqual(Object.keys(slots).sort(), [
      "back", "balloon", "beard", "body", "face", "front", "hair", "hairAlt",
      "handsOff", "handsOn", "head", "legs", "neck", "shield", "shoes", "waist", "wings",
    ]);
    assert.ok(Object.values(slots).every(slot => slot.type === "string"));
    assert.equal(player.additionalProperties.type, "string");
    assert.deepEqual(preview.properties.appearance.properties.hairMode.anyOf.map(v => v.const), ["full", "hat", "hide"]);
    const registered = definitions.map((tool) => tool.name);
    assert.equal(registered.includes("subagent"), false);
    assert.deepEqual(
      registered.filter((name) => name.startsWith("preview_terraria_")),
      [],
    );
    const art = session.agent.state.tools.find(
      (tool) => tool.name === "generate_2d_asset",
    );
    for (const type of ["image", "video"]) {
      const result = await art.execute("refs-" + type, {
        action: "generate",
        type,
        prompt: "Test",
        out: "your_mods/Test/asset." + (type === "image" ? "png" : "mp4"),
        reference: "your_mods/Test/ref.png",
      });
      assert.equal(result.details.ok, false);
      assert.match(result.content[0].text, /NO_BOUND_MOD/);
    }
  } finally {
    await session.dispose();
  }
});

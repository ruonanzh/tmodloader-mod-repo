import test from "node:test";
import assert from "node:assert/strict";
import { renderArtCard } from "../tools/art-card/render.ts";
import { encodeApng, encodePng } from "../.pi/lib/art-png.ts";
test("portable review embeds native and magnified frames with editable feedback and safe captions", () => {
  const image = { width: 4, height: 4, rgba: Buffer.alloc(64, 255) };
  const png = encodePng(image);
  const animation = encodeApng(
    [
      { image, delay: [1, 5] },
      { image, delay: [1, 4] },
    ],
    true,
  );
  const html = renderArtCard("<script>", png, animation, 2);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script|https?:/);
  assert.ok(html.includes(animation.toString("base64")));
  assert.match(html, /width="8"/);
  assert.match(html, /width="4"/);
  assert.match(html, /textarea name="feedback"/);
});

function scene(width, height, value) {
  const frame = (color) =>
    encodePng({ width, height, rgba: Buffer.alloc(width * height * 4, color) });
  return { original: frame(value), finished: frame(value + 1) };
}
const slot = scene(52, 52, 10);
const world = scene(112, 80, 20);
const right = scene(112, 80, 30);
const left = scene(112, 80, 40);
const card = (item) =>
  renderArtCard("Item", slot.original, slot.finished, 4, undefined, item);

test("item scenes compare each original and proposal before sprite details", () => {
  const html = card({
    slot,
    world,
    right,
    left,
    held: "shown",
    clipped: false,
  });
  assert.ok(html.includes("Offline simulation"));
  assert.doesNotMatch(
    html,
    /<script|https?:|pending|hidden while|outside the preview/,
  );
  const sources = Array.from(
    html.matchAll(/<img src="data:image\/png;base64,([^"]+)"/g),
    (m) => m[1],
  );
  assert.deepEqual(
    sources.slice(0, 8),
    [slot, world, right, left].flatMap((pair) =>
      [pair.original, pair.finished].map((bytes) => bytes.toString("base64")),
    ),
  );
  assert.match(html, /width="156" height="156"/);
  assert.match(html, /width="224" height="160"/);
  assert.ok(html.indexOf("Facing left") < html.indexOf("Sprite comparison"));
  assert.match(html, /textarea name="feedback"/);
});

test("item notices distinguish hidden, pending, clipped and missing textures", () => {
  const hidden = card({ slot, world, held: "hidden", clipped: false });
  assert.ok(hidden.includes("hidden while in use"));
  assert.doesNotMatch(hidden, /Facing|pending|outside the preview/);
  const pending = card({ slot, world, held: "pending", clipped: true });
  assert.match(pending, /Held preview pending/);
  assert.match(pending, /outside the preview/);
  assert.doesNotMatch(pending, /Facing|hidden while/);
  assert.match(card(null), /Game textures unavailable/);
  assert.doesNotMatch(
    card(undefined),
    /Game textures unavailable|Item preview/,
  );
});

test("embedded item sheets scope CSS and place sprite heading after state views", () => {
  const html = renderArtCard(
    "Sheet",
    slot.original,
    slot.finished,
    2,
    { views: [{ name: "Frames", strip: slot.original }] },
    { slot, world, held: "pending", clipped: false },
  );
  assert.match(html, /<body class="art-document"><div class="art-card">/);
  assert.doesNotMatch(html, /:root\{|\}body\{|\}main\{/);
  assert.ok(html.indexOf("Sprite comparison") > html.indexOf("State previews"));
});

test("first frame embeds full resolution previews once without download payloads", () => {
  const frame = (w, color) =>
    encodePng({ width: w, height: w, rgba: Buffer.alloc(w * w * 4, color) });
  const raw = frame(972, 19),
    game = frame(108, 43),
    firstFrame = frame(972, 75),
    character = frame(48, 98);
  const html = renderArtCard(
    "raccoon",
    undefined,
    game,
    1,
    undefined,
    undefined,
    {
      firstFrame,
      character,
      raw,
      transparent: frame(972, 100),
      key: "#ff00ff",
      block: 2,
    },
  );
  assert.doesNotMatch(html, /download=/);
  for (const png of [raw, character])
    assert.equal(html.split(png.toString("base64")).length - 1, 1);
  for (const png of [game, firstFrame])
    assert.ok(!html.includes(png.toString("base64")));
  assert.match(html, /Game PNG · 4×/);
  assert.match(html, /Game size · 1×/);
  assert.doesNotMatch(html, /<script/i);
});

test("motion embeds the exact sheet once and keeps the standalone video", () => {
  const html = renderArtCard(
    "bat",
    undefined,
    slot.original,
    1,
    undefined,
    undefined,
    {
      source: "bat.mp4",
      width: 52,
      height: 26,
      indices: [0, 4],
      duration: 0.2,
      ticksPerFrame: 6,
      sourcePreview: world.original,
    },
  );
  assert.doesNotMatch(html, /download=/);
  assert.match(html, /<video [^>]*src="bat.mp4"/);
  for (const png of [slot.original, world.original])
    assert.equal(html.split(png.toString("base64")).length - 1, 1);
  assert.match(html, /name="feedback"/);
});

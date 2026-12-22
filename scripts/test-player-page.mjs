import assert from "node:assert/strict";
import test from "node:test";
import { playerPage } from "../tools/player/page.mjs";

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0ioAAAAASUVORK5CYII=",
  "base64",
);
const summary = {
  name: "Iris",
  life: 283,
  maxLife: 405,
  mana: 60,
  maxMana: 140,
  difficulty: 0,
  hair: 5,
  skinVariant: 3,
  anglerQuestsFinished: 27,
  hairColor: "#7300DC",
  skinColor: "#FF7D5A",
  eyeColor: "#695A4B",
  shirtColor: "#AFA58C",
  underShirtColor: "#A0B4D7",
  pantsColor: "#FFE6AF",
  shoeColor: "#A0693C",
};

function render(options = {}) {
  return playerPage({ summary, base: png, equipped: png, ...options });
}

test("player pages include one labeled feedback field with or without artwork", () => {
  for (const html of [render(), render({ lang: "zh", base: undefined, equipped: undefined })]) {
    assert.equal(html.match(/<textarea\b[^>]*name="playerFeedback"/g)?.length, 1);
    assert.match(html, /<label for="player-feedback">[^<]+<\/label>/);
    assert.match(html, /<textarea\b[^>]*id="player-feedback"[^>]*><\/textarea>/);
  }
});

test("the standalone page embeds portraits and shows saved appearance and stats", () => {
  const html = render();
  assert.match(html, /<!doctype html>/i);
  assert.match(html, /<h1>Iris<\/h1>/);
  assert.match(html, /Base appearance/);
  assert.match(html, /Equipped appearance/);
  assert.equal((html.match(/src="data:image\/png;base64,/g) ?? []).length, 2);
  assert.match(html, /283 \/ 405/);
  assert.match(html, /60 \/ 140/);
  assert.match(html, /Classic/);
  assert.match(html, /Angler quests/);
  assert.match(html, />27</);
  assert.equal((html.match(/class="swatch"/g) ?? []).length, 7);
  assert.match(html, /#7300DC/);
  assert.doesNotMatch(html, /<script\b|<link\b|https?:\/\//i);
});

test("the text preview shows colors and grouped slots without empty art frames", () => {
  const html = render({
    base: null,
    equipped: null,
    items: {
      inventory: [
        { slot: 0, id: 8, label: "Torch", stack: 12, favorited: true },
        { slot: 57, id: 40, label: "Wooden Arrow", stack: 99 },
      ],
      armor: [{ slot: 0, id: 88, label: "Mining Helmet", stack: 1 }],
    },
    buffs: [{ slot: 0, id: 2, label: "Regeneration", time: 3900 }],
  });
  assert.match(html, /Last verified snapshot/);
  assert.match(html, /#7300DC/);
  assert.match(html, /283 \/ 405/);
  assert.match(html, /<h3>Hotbar<\/h3>[\s\S]*Torch/);
  assert.match(html, /<h3>Ammo<\/h3>[\s\S]*>58<\/span>[\s\S]*Wooden Arrow/);
  assert.match(html, /Mining Helmet/);
  assert.match(html, /Regeneration/);
  assert.match(html, /1:05/);
  assert.match(html, /Favorite/);
  assert.match(html, /\u00d799/);
  assert.doesNotMatch(html, /<figure>|<img src=|data-inventory-slot=|class="no-icon"|class="entry-icon"/);
});

test("the appearance section keeps a single available portrait", () => {
  const html = render({ equipped: null });
  assert.match(html, /<figcaption>Base appearance<\/figcaption>/);
  assert.doesNotMatch(html, /Equipped appearance/);
  assert.equal((html.match(/src="data:image\/png;base64,/g) ?? []).length, 1);
});

test("inventory keeps all 58 slots and lists filled slots with localized content", () => {
  const html = render({
    items: {
      inventory: [
        { slot: 57, id: 40, label: "Wooden Arrow", stack: 99, icon: png },
        { slot: 0, id: 3507, label: "Copper Shortsword", stack: 1,
          prefix: 36, prefixLabel: "Legendary", favorited: true, icon: png },
        { slot: 50, id: 71, label: "Copper Coin", stack: 20, icon: null },
      ],
      armor: [
        { slot: 0, id: 88, label: "Mining Helmet", stack: 1, icon: png },
        { slot: 10, id: 89, label: "Vanity Hat", stack: 1, icon: png },
      ],
      dye: [{ slot: 0, id: 1, label: "Red Dye", stack: 1, icon: png }],
      miscEquips: [{ slot: 3, id: 1, label: "Sample Mount", stack: 1, icon: png }],
      miscDyes: [{ slot: 3, id: 2, label: "Green Dye", stack: 1, icon: png }],
    },
    buffs: [{ slot: 0, id: 2, label: "Regeneration", time: 3900, icon: png }],
  });
  assert.deepEqual(
    [...html.matchAll(/data-inventory-slot="(\d+)"/g)].map((hit) => Number(hit[1])),
    Array.from({ length: 58 }, (_, i) => i + 1),
  );
  for (const label of [
    "Hotbar", "Coins", "Ammo", "Legendary Copper Shortsword", "Favorite", "Copper Coin",
    "Vanity", "Mining Helmet", "Vanity Hat", "Red Dye", "Sample Mount", "Green Dye",
    "Regeneration", "1:05",
  ]) {
    assert.ok(html.includes(label), label);
  }
  assert.match(html, /<li[^>]*>\s*<span[^>]*>58<\/span>[^<]*<span[^>]*>Wooden Arrow/);
  assert.match(html, /\u00d799/);
});

test("optional groups only print when populated", () => {
  const empty = render({
    summary: { ...summary, upgrades: { usedArcaneCrystal: false } },
  });
  for (const label of ["Piggy Bank", "Safe", "Defender's Forge", "Void Vault",
    "Permanent upgrades", "Research", "Custom content"]) {
    assert.ok(!empty.includes(label), label);
  }

  const full = render({
    summary: {
      ...summary,
      upgrades: { usedArcaneCrystal: true, usedAmbrosia: false },
      modData: [{ mod: "Fixture", name: "CustomPlayer", data: { lives: 7 } }],
      usedMods: ["Fixture"],
    },
    items: {
      bank: [{ slot: 8, id: 8, label: "Torch", stack: 21, icon: png }],
      bank3: [{ slot: 9, id: 9, label: "Wood", stack: 2, icon: null }],
      research: [{ id: 1, count: 5, label: "Iron Pickaxe", icon: null }],
    },
  });
  for (const label of ["Piggy Bank", "Defender&#39;s Forge", "Torch", "Wood", "Permanent upgrades",
    "Arcane Crystal", "Research", "Iron Pickaxe", "Custom content", "Fixture",
    "CustomPlayer", "lives"]) {
    assert.ok(full.includes(label), label);
  }
  assert.doesNotMatch(full, /Void Vault|Ambrosia|>Safe</);
  assert.match(full, /\u00d721/);
});

test("Simplified Chinese copy and untrusted saved values stay in the text", () => {
  const html = render({
    lang: "zh",
    summary: {
      ...summary,
      name: '<img src="x">&',
      hairColor: '#117733" onerror="alert(1)',
      modData: [{ mod: "A<B", name: "C", data: { value: "</pre><script>" } }],
    },
    warnings: ['<script>hidden</script>'],
    items: {
      inventory: [
        { slot: 1, id: 8, stack: 1, label: 'Torch"><em>', icon: "https://example.com/icon.png" },
      ],
    },
  });
  assert.match(html, /lang="zh-CN"/);
  assert.match(html, /\u751f\u547d/);
  assert.match(html, /\u7269\u54c1\u680f/);
  assert.match(html, /&lt;img src=&quot;x&quot;&gt;&amp;/);
  assert.match(html, /Torch&quot;&gt;&lt;em&gt;/);
  assert.match(html, /&lt;script&gt;hidden&lt;\/script&gt;/);
  assert.match(html, /A&lt;B/);
  assert.match(html, /&lt;\/pre&gt;&lt;script&gt;/);
  assert.doesNotMatch(html, /<script\b|onerror=|https?:\/\//i);
});

test("buff durations use whole saved seconds with a label for partial seconds", () => {
  const html = render({
    buffs: [
      { slot: 0, id: 1, label: "First effect", time: 550, icon: null },
      { slot: 1, id: 2, label: "Second effect", time: 600, icon: null },
      { slot: 2, id: 3, label: "Expiring effect", time: 59, icon: null },
    ],
  });
  const durations = [...html.matchAll(/class="duration">([^<]+)/g)].map((hit) => hit[1]);
  assert.deepEqual(durations, ["0:09", "0:10", "&lt;1s"]);
});

test("inventory stack badges provide a size for every digit", () => {
  const html = render({
    items: {
      inventory: [
        { slot: 0, id: 8, label: "Torch", stack: 9999, icon: png },
        { slot: 1, id: 8, label: "Torch", stack: 9, icon: png },
        { slot: 2, id: 1, label: "Custom item", stack: 2147483647, icon: null },
      ],
    },
  });
  assert.deepEqual(
    [...html.matchAll(/class="stack" style="--digits:(\d+)">(\d+)<\/span>/g)]
      .map(([, length, count]) => [length, count]),
    [["4", "9999"], ["1", "9"], ["10", "2147483647"]],
  );
});

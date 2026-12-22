const chinese = new Map([
  ["Feedback for the assistant", "\u7ed9\u52a9\u624b\u7684\u53cd\u9988"],
  ["Describe any changes to this character. You can send this with your comments.", "\u5199\u4e0b\u60f3\u5bf9\u8fd9\u4e2a\u89d2\u8272\u505a\u7684\u4fee\u6539\uff0c\u53ef\u4ee5\u548c\u6279\u6ce8\u4e00\u8d77\u53d1\u9001\u3002"],
  ["Player preset", "\u89d2\u8272\u9884\u8bbe"],
  ["Last verified snapshot", "\u6700\u8fd1\u4e00\u6b21\u9a8c\u8bc1\u7684\u5feb\u7167"],
  ["Appearance", "\u5916\u89c2"],
  ["Portrait artwork is unavailable.", "\u7acb\u7ed8\u6682\u4e0d\u53ef\u7528\u3002"],
  ["Item and buff artwork is unavailable.", "\u7269\u54c1\u548c\u72b6\u6001\u56fe\u6807\u6682\u4e0d\u53ef\u7528\u3002"],
  ["Base appearance", "\u57fa\u7840\u5916\u89c2"],
  ["Equipped appearance", "\u88c5\u5907\u5916\u89c2"],
  ["Hair", "\u5934\u53d1"],
  ["Skin", "\u80a4\u8272"],
  ["Eyes", "\u773c\u775b"],
  ["Shirt", "\u4e0a\u8863"],
  ["Undershirt", "\u5185\u8863"],
  ["Pants", "\u88e4\u5b50"],
  ["Shoes", "\u978b\u5b50"],
  ["Life", "\u751f\u547d"],
  ["Mana", "\u9b54\u529b"],
  ["Difficulty", "\u96be\u5ea6"],
  ["Classic", "\u7ecf\u5178"],
  ["Mediumcore", "\u4e2d\u6838"],
  ["Hardcore", "\u786c\u6838"],
  ["Journey", "\u65c5\u9014"],
  ["Hairstyle", "\u53d1\u578b"],
  ["Style", "\u6837\u5f0f"],
  ["Angler quests", "\u6e14\u592b\u4efb\u52a1"],
  ["Accessories and vanity accessories are omitted from the portrait.", "\u7acb\u7ed8\u672a\u663e\u793a\u914d\u9970\u548c\u65f6\u88c5\u914d\u9970\u3002"],
  ["Miscellaneous equipment is omitted from the portrait.", "\u7acb\u7ed8\u672a\u663e\u793a\u5176\u4ed6\u88c5\u5907\u3002"],
  ["Dyes are omitted from the portrait.", "\u7acb\u7ed8\u672a\u663e\u793a\u67d3\u6599\u6548\u679c\u3002"],
  ["Missing portrait texture", "\u7f3a\u5c11\u7acb\u7ed8\u8d34\u56fe"],
  ["Unavailable portrait texture", "\u7acb\u7ed8\u8d34\u56fe\u4e0d\u53ef\u7528"],
  ["Some colors could not be fully restored in", "\u90e8\u5206\u989c\u8272\u65e0\u6cd5\u5b8c\u5168\u8fd8\u539f"],
  ["Skipped portrait item", "\u7acb\u7ed8\u672a\u663e\u793a\u6b64\u7269\u54c1"],
  ["Equipment", "\u88c5\u5907"],
  ["Vanity", "\u65f6\u88c5"],
  ["Dye", "\u67d3\u6599"],
  ["Head", "\u5934\u90e8"],
  ["Body", "\u8eaf\u5e72"],
  ["Legs", "\u817f\u90e8"],
  ["Accessory", "\u914d\u9970"],
  ["Other equipment", "\u5176\u4ed6\u88c5\u5907"],
  ["Pet", "\u5ba0\u7269"],
  ["Light pet", "\u7167\u660e\u5ba0\u7269"],
  ["Minecart", "\u77ff\u8f66"],
  ["Mount", "\u5750\u9a91"],
  ["Grappling hook", "\u6293\u94a9"],
  ["Inventory", "\u7269\u54c1\u680f"],
  ["Hotbar", "\u5feb\u6377\u680f"],
  ["Backpack", "\u80cc\u5305"],
  ["Coins", "\u94b1\u5e01"],
  ["Ammo", "\u5f39\u836f"],
  ["Slot contents", "\u69fd\u4f4d\u7269\u54c1"],
  ["Slot", "\u69fd\u4f4d"],
  ["Empty", "\u7a7a"],
  ["No saved items", "\u6ca1\u6709\u5df2\u4fdd\u5b58\u7684\u7269\u54c1"],
  ["Favorite", "\u5df2\u6536\u85cf"],
  ["Prefix", "\u4fee\u9970\u8bed"],
  ["Buffs", "\u589e\u76ca\u4e0e\u51cf\u76ca"],
  ["<1s", "<1 \u79d2"],
  ["No saved buffs", "\u6ca1\u6709\u5df2\u4fdd\u5b58\u7684\u72b6\u6001\u6548\u679c"],
  ["Storage", "\u50a8\u7269"],
  ["Piggy Bank", "\u732a\u732a\u5b58\u94b1\u7f50"],
  ["Safe", "\u4fdd\u9669\u7bb1"],
  ["Defender's Forge", "\u62a4\u536b\u7194\u7089"],
  ["Void Vault", "\u865a\u7a7a\u4fdd\u9669\u5e93"],
  ["Permanent upgrades", "\u6c38\u4e45\u589e\u5f3a"],
  ["Demon Heart", "\u6076\u9b54\u4e4b\u5fc3"],
  ["Torch God's Favor", "\u706b\u628a\u795e\u5fbd\u7ae0"],
  ["Artisan Loaf", "\u5de5\u5320\u9762\u5305"],
  ["Vital Crystal", "\u751f\u547d\u6c34\u6676"],
  ["Aegis Fruit", "\u57c3\u7678\u65af\u679c"],
  ["Arcane Crystal", "\u5965\u672f\u6c34\u6676"],
  ["Galaxy Pearl", "\u94f6\u6cb3\u73cd\u73e0"],
  ["Gummy Worm", "\u9ecf\u6027\u8815\u866b"],
  ["Ambrosia", "\u73cd\u9990"],
  ["Minecart Upgrade Kit", "\u77ff\u8f66\u5347\u7ea7\u5305"],
  ["Research", "\u7814\u7a76"],
  ["Custom content", "\u6a21\u7ec4\u5185\u5bb9"],
  ["Preview notes", "\u9884\u89c8\u8bf4\u660e"],
]);

const difficulty = ["Classic", "Mediumcore", "Hardcore", "Journey"];
const colors = [
  ["hairColor", "Hair"], ["skinColor", "Skin"], ["eyeColor", "Eyes"],
  ["shirtColor", "Shirt"], ["underShirtColor", "Undershirt"],
  ["pantsColor", "Pants"], ["shoeColor", "Shoes"],
];
const storage = [
  ["bank", "Piggy Bank"], ["bank2", "Safe"],
  ["bank3", "Defender's Forge"], ["bank4", "Void Vault"],
];
const upgrades = [
  ["extraAccessory", "Demon Heart"],
  ["unlockedBiomeTorches", "Torch God's Favor"],
  ["ateArtisanBread", "Artisan Loaf"],
  ["usedAegisCrystal", "Vital Crystal"],
  ["usedAegisFruit", "Aegis Fruit"],
  ["usedArcaneCrystal", "Arcane Crystal"],
  ["usedGalaxyPearl", "Galaxy Pearl"],
  ["usedGummyWorm", "Gummy Worm"],
  ["usedAmbrosia", "Ambrosia"],
  ["unlockedSuperCart", "Minecart Upgrade Kit"],
];
const miscSlots = ["Pet", "Light pet", "Minecart", "Mount", "Grappling hook"];
const htmlEntities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

function escape(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => htmlEntities[char]);
}

function hasImage(buffer) {
  return Buffer.isBuffer(buffer) && buffer.length > 0;
}

function image(buffer, attributes) {
  if (!hasImage(buffer)) return "";
  return `<img src="data:image/png;base64,${buffer.toString("base64")}" ${attributes}>`;
}

function entryLabel(entry) {
  return entry.label ?? (entry.mod ? [entry.mod, entry.name].filter(Boolean).join("/") : entry.name ?? `#${entry.id}`);
}

function origin(entry) {
  if (!entry.mod || entryLabel(entry).startsWith(entry.mod + "/")) return "";
  return `<small class="origin">${escape(entry.mod)}</small>`;
}

function itemLabel(item, translate) {
  const name = entryLabel(item);
  if (!item.prefix) return name;
  if (item.prefixLabel) return `${item.prefixLabel} ${name}`;
  return `${name} (${translate("Prefix")} #${item.prefix})`;
}

function details(item, translate) {
  const favorite = item.favorited ? `<span class="favorite">${translate("Favorite")}</span>` : "";
  const quantity = item.stack > 1 ? `<span class="quantity">\u00d7${escape(item.stack)}</span>` : "";
  return favorite + quantity;
}

function entryIcon(entry) {
  const art = image(entry.icon, 'alt="" aria-hidden="true"');
  return art ? `<span class="entry-icon">${art}</span>` : "";
}

function meter(label, value, max, kind) {
  if (!Number.isFinite(value) || !Number.isFinite(max)) return "";
  return `<div class="vital ${kind}">
    <div><label for="player-${kind}">${label}</label><strong>${escape(value)} / ${escape(max)}</strong></div>
    <meter id="player-${kind}" min="0" max="${escape(max)}" value="${escape(value)}"></meter>
  </div>`;
}

function warningLabel(warning, translate) {
  for (const prefix of ["Missing portrait texture", "Unavailable portrait texture", "Some colors could not be fully restored in"]) {
    if (warning.startsWith(prefix)) return translate(prefix) + warning.slice(prefix.length);
  }
  const skipped = /^Skipped (?:head|body|legs) (?:armor|vanity) item (.+) \((?:modded|unknown item ID)\)\.$/.exec(warning);
  if (skipped && translate("Skipped portrait item") !== "Skipped portrait item") {
    return `${translate("Skipped portrait item")} ${skipped[1]}`;
  }
  return translate(warning);
}

function appearance(summary, base, equipped, translate) {
  const frames = [[base, "Base appearance"], [equipped, "Equipped appearance"]]
    .filter(([png]) => hasImage(png))
    .map(([png, key]) => {
      const label = translate(key);
      return `<figure><div class="portrait-stage">
        ${image(png, `class="portrait" width="59" height="66" alt="${escape(label)}"`)}
      </div><figcaption>${label}</figcaption></figure>`;
    }).join("");
  const swatches = colors
    .filter(([field]) => /^#[\da-f]{6}$/i.test(summary[field]))
    .map(([field, label]) => {
      const color = summary[field];
      return `<div class="swatch"><dt><span style="--swatch:${color}" aria-hidden="true"></span>${translate(label)}</dt><dd>${color}</dd></div>`;
    }).join("");
  return `<section class="card appearance${frames ? "" : " colors-only"}">
    <h2>${translate("Appearance")}</h2>
    ${frames ? `<div class="portraits">${frames}</div>` : ""}
    <dl class="swatches">${swatches}</dl>
  </section>`;
}

function status(summary, buffs, translate) {
  const stats = [
    ["Difficulty", difficulty[summary.difficulty] ? translate(difficulty[summary.difficulty]) : summary.difficulty],
    ["Angler quests", summary.anglerQuestsFinished],
    ["Hairstyle", summary.hair],
    ["Style", summary.skinVariant],
  ].filter(([, value]) => value !== undefined)
    .map(([label, value]) => `<div><dt>${translate(label)}</dt><dd>${escape(value)}</dd></div>`).join("");
  const buffRows = buffs.map((buff) => {
    const seconds = Math.floor(buff.time / 60);
    const duration = buff.time > 0 && seconds === 0
      ? translate("<1s")
      : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
    return `<li>${entryIcon(buff)}<span>${escape(entryLabel(buff))}${origin(buff)}</span><span class="duration">${escape(duration)}</span></li>`;
  }).join("");
  return `<section class="card status">
    ${meter(translate("Life"), summary.life, summary.maxLife, "life")}
    ${meter(translate("Mana"), summary.mana, summary.maxMana, "mana")}
    ${stats ? `<dl class="stats">${stats}</dl>` : ""}
    <h2>${translate("Buffs")}</h2>
    ${buffRows ? `<ul class="buffs">${buffRows}</ul>` : `<p class="muted">${translate("No saved buffs")}</p>`}
  </section>`;
}

function bySlot(entries) {
  return new Map(entries.map((entry) => [entry.slot, entry]));
}

function equipment(items, translate) {
  const armor = bySlot(items.armor);
  const dye = bySlot(items.dye);
  const misc = bySlot(items.miscEquips);
  const miscDye = bySlot(items.miscDyes);

  function cell(item) {
    if (!item) return `<td><span class="gear-empty" aria-label="${translate("Empty")}">\u2014</span></td>`;
    return `<td><div class="gear-content">${entryIcon(item)}<span>${escape(itemLabel(item, translate))}${origin(item)}${details(item, translate)}</span></div></td>`;
  }

  const bodyRows = Array.from({ length: 10 }, (_, i) => {
    const pieces = [armor.get(i), armor.get(i + 10), dye.get(i)];
    if (i >= 3 && pieces.every((item) => !item)) return "";
    const position = i < 3 ? translate(["Head", "Body", "Legs"][i]) : `${translate("Accessory")} ${i - 2}`;
    return `<tr><th scope="row">${position}</th>${pieces.map(cell).join("")}</tr>`;
  }).join("");
  const miscRows = miscSlots.map((position, i) => {
    if (!misc.has(i) && !miscDye.has(i)) return "";
    return `<tr><th scope="row">${translate(position)}</th>${cell(misc.get(i))}${cell(miscDye.get(i))}</tr>`;
  }).join("");
  const otherEquipment = miscRows ? `<h3>${translate("Other equipment")}</h3>
    <table class="misc" aria-label="${translate("Other equipment")}"><thead><tr>
      <th scope="col">${translate("Slot")}</th><th scope="col">${translate("Equipment")}</th>
      <th scope="col">${translate("Dye")}</th>
    </tr></thead><tbody>${miscRows}</tbody></table>` : "";
  return `<section class="card equipment">
    <h2>${translate("Equipment")}</h2>
    <table aria-label="${translate("Equipment")}"><thead><tr>
      <th scope="col">${translate("Slot")}</th><th scope="col">${translate("Equipment")}</th>
      <th scope="col">${translate("Vanity")}</th><th scope="col">${translate("Dye")}</th>
    </tr></thead><tbody>${bodyRows}</tbody></table>
    ${otherEquipment}
  </section>`;
}

function itemList(entries, translate, showIcons = false) {
  const rows = [...entries].sort((a, b) => a.slot - b.slot).map((item) => {
    const preview = showIcons ? entryIcon(item) : "";
    return `<li><span class="slot-number">${escape(item.slot + 1)}</span>${preview}<span class="item-name">${escape(itemLabel(item, translate))}${origin(item)}</span>${details(item, translate)}</li>`;
  }).join("");
  return `<ol class="item-list" aria-label="${translate("Slot contents")}">${rows}</ol>`;
}

function inventory(entries, translate, showTiles) {
  if (!showTiles) {
    const groups = [["Hotbar", 0, 10], ["Backpack", 10, 50], ["Coins", 50, 54], ["Ammo", 54, 58]];
    const lists = groups.map(([name, start, end]) => {
      const group = entries.filter(({ slot }) => slot >= start && slot < end);
      return group.length ? `<div><h3>${translate(name)}</h3>${itemList(group, translate)}</div>` : "";
    }).join("");
    return `<section class="card inventory inventory-list">
      <h2>${translate("Inventory")}</h2>
      ${lists || `<p class="muted">${translate("No saved items")}</p>`}
    </section>`;
  }
  const contents = bySlot(entries);

  function slot(i) {
    const item = contents.get(i);
    const label = item ? itemLabel(item, translate) : translate("Empty");
    const favorite = item?.favorited ? ` <span class="pin" aria-hidden="true">\u2736</span>` : "";
    const count = item?.stack > 1 ? String(item.stack) : "";
    const stack = count ? ` <span class="stack" style="--digits:${count.length}">${escape(count)}</span>` : "";
    const art = item ? image(item.icon, 'alt="" aria-hidden="true"') || '<span class="no-icon" aria-hidden="true"></span>' : "";
    return `<li class="tile${item ? " filled" : ""}" data-inventory-slot="${i + 1}" title="${escape(label)}">${art}${favorite}${stack}</li>`;
  }

  function group(name, start, count, kind) {
    const label = translate(name);
    const slots = Array.from({ length: count }, (_, i) => slot(start + i)).join("");
    return `<div><h3>${label}</h3><ol class="tiles ${kind}" aria-label="${label}">${slots}</ol></div>`;
  }

  return `<section class="card inventory">
    <h2>${translate("Inventory")}</h2>
    ${group("Hotbar", 0, 10, "hotbar")}
    <ol class="tiles pack" start="11" aria-label="${translate("Inventory")}">${Array.from({ length: 40 }, (_, i) => slot(i + 10)).join("")}</ol>
    <div class="side-slots">${group("Coins", 50, 4, "coins")}${group("Ammo", 54, 4, "ammo")}</div>
    ${entries.length ? `<h3>${translate("Slot contents")}</h3>${itemList(entries, translate)}` : ""}
  </section>`;
}

function extras(summary, items, translate) {
  const banks = storage.filter(([key]) => items[key].length).map(([key, label]) =>
    `<div><h3>${escape(translate(label))}</h3>${itemList(items[key], translate, true)}</div>`,
  ).join("");
  const used = upgrades.filter(([field]) => summary.upgrades?.[field] === true).map(([, label]) =>
    `<li>${escape(translate(label))}</li>`,
  ).join("");
  const research = items.research.map((item) =>
    `<li>${entryIcon(item)}<span class="item-name">${escape(entryLabel(item))}${origin(item)}</span><span class="quantity">\u00d7${escape(item.count)}</span></li>`,
  ).join("");
  const mods = (summary.usedMods ?? []).map((label) => `<li>${escape(label)}</li>`).join("");
  const modData = (summary.modData ?? []).map(({ mod, name, data }) =>
    `<details><summary>${escape(mod)} / ${escape(name)}</summary><pre>${escape(JSON.stringify(data, null, 2))}</pre></details>`,
  ).join("");
  const sections = [
    ["Storage", banks],
    ["Permanent upgrades", used && `<ul class="tags">${used}</ul>`],
    ["Research", research && `<ul class="research">${research}</ul>`],
    ["Custom content", (mods || modData) && `${mods ? `<ul class="tags">${mods}</ul>` : ""}${modData}`],
  ].filter(([, html]) => html);
  return sections.map(([title, html]) =>
    `<section class="card extra"><h2>${translate(title)}</h2>${html}</section>`,
  ).join("");
}

export function playerPage({ summary, base, equipped, warnings = [], items = {}, buffs = summary.buffs ?? [], lang = "en" }) {
  const language = lang === "zh" ? "zh-CN" : "en";
  const translate = lang === "zh" ? (label) => chinese.get(label) ?? label : (label) => label;
  const groups = ["inventory", "armor", "dye", "miscEquips", "miscDyes", "research", ...storage.map(([key]) => key)];
  const entries = Object.fromEntries(groups.map((key) => [key, items[key] ?? summary[key] ?? []]));
  const name = escape(summary.name);
  const title = translate("Player preset");
  const notes = [...new Set(warnings.map((warning) => warningLabel(warning, translate)))];
  const showTiles = hasImage(base) || hasImage(equipped) || entries.inventory.some((entry) => hasImage(entry.icon));
  return `<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${name} \u00b7 ${title}</title>
<style>${styles}</style>
</head>
<body>
<main class="player-page" lang="${language}">
  <header class="profile"><p class="profile-type">${title}</p><h1>${name}</h1><p class="snapshot">${translate("Last verified snapshot")}</p></header>
  <div class="overview">
    ${appearance(summary, base, equipped, translate)}
    ${status(summary, buffs, translate)}
  </div>
  ${notes.length ? `<aside class="notes"><h2>${translate("Preview notes")}</h2><ul>${notes.map((note) => `<li>${escape(note)}</li>`).join("")}</ul></aside>` : ""}
  <div class="loadout">
    ${inventory(entries.inventory, translate, showTiles)}
    ${equipment(entries, translate)}
  </div>
  ${extras(summary, entries, translate)}
  <section class="card extra">
    <h2><label for="player-feedback">${translate("Feedback for the assistant")}</label></h2>
    <textarea id="player-feedback" name="playerFeedback" rows="4" placeholder="${translate("Describe any changes to this character. You can send this with your comments.")}"></textarea>
  </section>
</main>
</body>
</html>`;
}

const styles = `
.player-page {
  --ground: #111827;
  --panel: #1d2940;
  --frame: #405570;
  --accent: #49c6b9;
  --heading: #f4eddb;
  --text: #f7f3ee;
  --muted: #bac6d8;
  --well: #151f32;
  --line: #344760;
  --dim-accent: #89d6ce;
  --pad: 12px;
  max-width: 860px;
  margin: 0 auto;
  color: var(--text);
  background: var(--ground);
  border: 1px solid var(--frame);
  font: 14px/1.45 system-ui, sans-serif;
  container-type: inline-size;
  overflow-wrap: anywhere;
}
.player-page *, .player-page *::before, .player-page *::after {
  box-sizing: border-box;
}
.player-page :is(h1, h2, h3, figure, p, ul, ol, dl, dd) {
  margin: 0;
}
.player-page :is(h1, h2) {
  color: var(--heading);
  font-family: Georgia, "Songti SC", SimSun, serif;
  font-weight: 600;
  line-height: 1.1;
}
.player-page h2 {
  font-size: 21px;
  margin: 0 0 12px;
}
.player-page h3 {
  color: var(--dim-accent);
  font-size: 12px;
  line-height: 1.25;
  margin: 0 0 6px;
}
.player-page .profile {
  border-top: 3px solid var(--accent);
  border-bottom: 1px solid var(--frame);
  background: linear-gradient(107deg, #253852, #1b283f 58%, #153b43);
  padding: 14px var(--pad) 16px;
}
.player-page .profile-type {
  color: var(--dim-accent);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: .12em;
  text-transform: uppercase;
}
.player-page .profile .snapshot {
  margin-top: 6px;
  color: var(--muted);
  font-size: 12px;
}
.player-page h1 {
  margin: 4px 0 0;
  font-size: clamp(29px, 6cqi, 48px);
  letter-spacing: -.02em;
}
.player-page :is(.overview, .loadout) {
  display: grid;
  align-items: start;
  gap: 10px;
  margin: 10px;
}
.player-page .card {
  min-width: 0;
  padding: var(--pad);
  background: var(--panel);
  border: 1px solid var(--line);
}
.player-page .portraits {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
.player-page .portraits:has(figure:only-child) {
  grid-template-columns: minmax(0, 1fr);
}
.player-page .portraits figure {
  min-width: 0;
  border: 1px solid var(--frame);
  background: var(--well);
}
.player-page .portrait-stage {
  display: grid;
  position: relative;
  place-items: center;
  grid-template-columns: minmax(0, 1fr);
  overflow: hidden;
  background:
    radial-gradient(circle at 25% 26%, #d1d6ae 0 3px, #97c9c736 4px, transparent 22px),
    radial-gradient(circle at 65% 41%, #396a6c 0%, transparent 68%),
    linear-gradient(175deg, #142944 15%, #2b5664 68%, #143338 100%);
}
.player-page .portrait-stage::before,
.player-page .portrait-stage::after {
  content: "";
  position: absolute;
  inset: auto 0 0;
  height: 44%;
  background: #214953;
  clip-path: polygon(0 20%, 12% 20%, 12% 33%, 24% 33%, 24% 49%, 41% 49%, 41% 59%, 54% 59%, 54% 43%, 69% 43%, 69% 30%, 82% 30%, 82% 16%, 100% 16%, 100% 100%, 0 100%);
}
.player-page .portrait-stage::after {
  height: 27%;
  background: linear-gradient(#38626b, #243e52);
  clip-path: polygon(0 53%, 13% 53%, 13% 41%, 25% 41%, 25% 31%, 75% 31%, 75% 41%, 87% 41%, 87% 53%, 100% 53%, 100% 100%, 0 100%);
}
.player-page img.portrait {
  grid-area: 1 / 1;
  align-self: center;
  justify-self: center;
  position: relative;
  z-index: 1;
  width: 118px;
  height: 132px;
  max-width: none;
  image-rendering: pixelated;
  filter: drop-shadow(2px 3px 0 #13223580);
}
.player-page figcaption {
  padding: 6px 3px;
  border-top: 1px solid var(--frame);
  text-align: center;
  font-size: 11px;
  font-weight: 700;
}
.player-page .swatches {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(64px, 1fr));
  gap: 4px;
  margin-top: 9px;
}
.player-page .swatch {
  position: relative;
  padding: 4px 3px;
  border: 1px solid var(--line);
  background: #192439;
  text-align: center;
  font-size: 10px;
}
.player-page .swatch dt span {
  display: block;
  height: 9px;
  border: 1px solid #ffffff40;
  margin-bottom: 3px;
  background: var(--swatch);
}
.player-page .swatch dd {
  color: var(--muted);
  font: 9px/1.4 ui-monospace, monospace;
}
.player-page .colors-only .swatches {
  grid-template-columns: repeat(auto-fit, minmax(96px, 1fr));
  gap: 6px;
  margin-top: 0;
}
.player-page .colors-only .swatch {
  padding: 5px;
  font-size: 12px;
}
.player-page .colors-only .swatch dt span {
  height: 20px;
}
.player-page .colors-only .swatch dd {
  font-size: 11px;
}
.player-page .vital {
  --bar: #e97786;
  margin-bottom: 10px;
}
.player-page .vital.mana {
  --bar: #82aafa;
}
.player-page .vital div {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  color: var(--muted);
  font-size: 12px;
}
.player-page .vital strong {
  color: var(--text);
}
.player-page meter {
  appearance: none;
  display: block;
  width: 100%;
  height: 10px;
  margin-top: 3px;
  background: var(--well);
}
.player-page meter::-webkit-meter-bar {
  min-height: 10px;
  border: 1px solid var(--frame);
  border-radius: 0;
  background: var(--well);
}
.player-page meter::-webkit-meter-optimum-value {
  border-radius: 0;
  background: repeating-linear-gradient(90deg, transparent 0 18px, #11182733 18px 20px), var(--bar);
}
.player-page meter::-moz-meter-bar {
  background: var(--bar);
}
.player-page .stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  row-gap: 7px;
  padding: 9px 0;
  margin: 11px 0;
  border-block: 1px solid var(--line);
  font-size: 12px;
}
.player-page .stats div {
  padding-inline: 6px;
}
.player-page .stats dt {
  color: var(--muted);
}
.player-page .stats dd {
  color: var(--heading);
  font-weight: 650;
}
.player-page :is(.muted, .duration, .quantity, .slot-number) {
  color: var(--muted);
  font-size: 12px;
}
.player-page :is(.duration, .quantity, .slot-number, .vital strong) {
  font-variant-numeric: tabular-nums;
}
.player-page :is(.buffs, .research, .item-list, .tiles, .tags) {
  padding: 0;
  list-style: none;
}
.player-page :is(.buffs, .research) li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 7px;
  padding-block: 3px;
  font-size: 13px;
}
.player-page :is(.buffs, .research) li:has(.entry-icon) {
  grid-template-columns: auto minmax(0, 1fr) auto;
}
.player-page .entry-icon {
  display: grid;
  width: 24px;
  height: 24px;
  place-items: center;
  flex: none;
  border: 1px solid var(--line);
  background: var(--well);
}
.player-page :is(.tile, .entry-icon) img {
  display: block;
  max-width: 85%;
  max-height: 85%;
  width: auto;
  height: auto;
  object-fit: contain;
  image-rendering: pixelated;
}
.player-page .no-icon {
  width: 7px;
  height: 7px;
  transform: rotate(45deg);
  border: 1px solid var(--dim-accent);
}
.player-page .notes {
  margin: 10px;
  padding: 8px var(--pad);
  background: #252b3c;
  border-left: 2px solid #e4bf80;
}
.player-page .notes h2 {
  margin-bottom: 4px;
  color: #e4bf80;
  font: 700 12px/1.25 system-ui, sans-serif;
}
.player-page .notes ul {
  padding-left: 16px;
  font-size: 11px;
}
.player-page .tiles {
  display: grid;
  grid-template-columns: repeat(10, minmax(0, 1fr));
  gap: 3px;
}
.player-page .tiles.pack {
  margin-top: 4px;
}
.player-page :is(.coins, .ammo) {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}
.player-page .tile {
  container-type: inline-size;
  position: relative;
  display: grid;
  place-items: center;
  min-width: 0;
  aspect-ratio: 1;
  border: 1px solid #384c6b;
  background: #18253c;
}
.player-page .tile.filled {
  background: #2b4563;
  border-color: #617d9c;
}
.player-page :is(.hotbar, .coins, .ammo) .tile {
  border-color: #4a7786;
}
.player-page .stack,
.player-page .pin {
  position: absolute;
  padding-inline: 1px;
  color: var(--text);
  background: #0f192a;
}
.player-page .stack {
  right: 0;
  bottom: 0;
  white-space: nowrap;
  font: 700 min(11px, calc((100cqi - 2px) * 1.5 / var(--digits)))/1 ui-monospace, monospace;
}
.player-page .pin {
  top: 0;
  left: 0;
  color: #f4d78e;
  font: 700 clamp(8px, 30cqi, 12px)/1 system-ui, sans-serif;
}
.player-page .side-slots {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  max-width: 74%;
  margin: 10px 0 13px;
}
.player-page .item-list li {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 0;
  border-top: 1px solid var(--line);
  font-size: 12px;
}
.player-page .inventory-list > div + div {
  margin-top: 14px;
}
.player-page .item-list .slot-number {
  flex: none;
  min-width: 2ch;
  text-align: right;
}
.player-page .item-name {
  flex: 1;
}
.player-page .favorite {
  color: #f4d78e;
  font-size: 10px;
}
.player-page .origin {
  display: block;
  color: var(--muted);
  font-size: 10px;
}
.player-page .equipment table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
  font-size: 11px;
  line-height: 1.3;
}
.player-page .equipment th,
.player-page .equipment td {
  text-align: left;
  vertical-align: middle;
  border: 0;
  border-bottom: 1px solid var(--line);
  padding: 5px 3px;
}
.player-page .equipment thead {
  color: var(--dim-accent);
  background: var(--well);
}
.player-page .equipment tbody th {
  color: var(--muted);
  font-weight: 500;
}
.player-page .equipment tbody tr:nth-child(3) {
  border-bottom: 2px solid var(--frame);
}
.player-page .equipment .misc tbody tr:nth-child(3) {
  border-bottom: 0;
}
.player-page .equipment h3 {
  margin-top: 12px;
}
.player-page .gear-content {
  display: flex;
  flex-wrap: wrap;
  gap: 3px;
  align-items: center;
}
.player-page .gear-content > span:last-child {
  flex: 1 1 48px;
  min-width: 0;
}
.player-page .gear-content :is(.favorite, .quantity) {
  display: block;
}
.player-page .gear-empty {
  color: #8094b3;
}
.player-page .extra {
  margin: 10px;
}
.player-page #player-feedback {
  display: block;
  width: 100%;
  resize: vertical;
  padding: 10px;
  border: 1px solid var(--frame);
  background: var(--well);
  color: var(--text);
  font: inherit;
}
.player-page #player-feedback::placeholder {
  color: var(--muted);
}
.player-page #player-feedback:focus {
  outline: 2px solid var(--accent);
}
.player-page .extra > div + div {
  margin-top: 12px;
}
.player-page .tags {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.player-page .tags li {
  border: 1px solid var(--line);
  padding: 3px 6px;
  background: var(--well);
  color: var(--dim-accent);
  font-size: 12px;
}
.player-page details {
  margin-top: 7px;
  font-size: 12px;
}
.player-page summary {
  cursor: pointer;
}
.player-page pre {
  padding: 7px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  background: var(--well);
}
@container (max-width: 300px) {
  .player-page :is(.overview, .loadout, .extra, .notes) {
    margin-inline: 6px;
  }
  .player-page .card {
    padding: 8px;
  }
  .player-page .tiles {
    gap: 2px;
  }
}
@container (min-width: 415px) {
  .player-page img.portrait {
    width: 177px;
    height: 198px;
  }
}
@container (min-width: 670px) {
  .player-page .overview {
    grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
    align-items: stretch;
  }
  .player-page .loadout {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.04fr);
  }
  .player-page .profile {
    padding: 18px 20px 20px;
  }
  .player-page .card {
    padding: 14px;
  }
}
`;

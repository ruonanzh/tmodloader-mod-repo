import type { ItemScenes, ScenePair } from "../../.pi/lib/item-scenes.ts";
import type { ItemStage } from "../../.pi/lib/item-stage.ts";
import { encodePng, readPngSize } from "../../.pi/lib/art-png.ts";
const escape = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const img = (bytes: Buffer, w: number, h: number, alt: string) =>
  `<img src="data:image/png;base64,${bytes.toString("base64")}" width="${w}" height="${h}" alt="${escape(alt)}">`;
function itemViews(item: ItemScenes | null | undefined, compare: boolean) {
  if (item === undefined) return "";
  if (!item)
    return compare
      ? '<p class="notice">Game textures unavailable. Only the sprite comparison is shown.</p>'
      : '<p class="notice">Game textures unavailable.</p>';

  function row(pair: ScenePair, title: string, scale = 2) {
    const { width, height } = readPngSize(pair.original);
    const cell = (bytes: Buffer, label: string) =>
      `<td>${img(bytes, width * scale, height * scale, title + " · " + label)}</td>`;
    return `<tr><th scope="row">${title}</th>${compare ? cell(pair.original, "Original") : ""}${cell(pair.finished, compare ? "Proposal" : "Finished")}</tr>`;
  }
  const { right, left } = item;
  const shown = item.held === "shown" && right && left;
  return `<section class="scenes">
<h2>Item preview</h2><p>Offline simulation. Appearance in Terraria may differ.</p>
<table><thead><tr><td></td>${compare ? '<th scope="col">Original</th><th scope="col">Proposal</th>' : '<th scope="col">Finished</th>'}</tr></thead>
<tbody>${row(item.slot, "Inventory slot", 3)}${row(item.world, "World drop")}
${item.plate ? row(item.plate, "Food platter") : ""}
${shown ? row(right, "Held item · Facing right") + row(left, "Held item · Facing left") : ""}
</tbody></table>
${shown ? "" : item.held === "hidden" ? "<p>This item is hidden while in use.</p>" : "<p>Held preview pending. Check the pose in Terraria.</p>"}
${item.clipped ? '<p class="notice">Some pixels fall outside the preview. Check the item in Terraria.</p>' : ""}
</section>`;
}

type Furniture = {
  width: number;
  height: number;
  views: { label: string; png: Buffer; scene?: Buffer }[];
  icon?: Buffer;
};

function furnitureViews(
  { width, height, views, icon }: Furniture,
  original: Buffer | undefined,
  asset: Buffer,
) {
  const { width: w, height: h } = readPngSize(views[0].png);
  const selectors =
    views.length === 1
      ? ""
      : views
          .map(
            ({ png }, i) =>
              `<label><input type="radio" name="state" value="${i}" aria-label="State ${i + 1}" ${i === 0 ? "checked" : ""}>${img(png, w, h, "State " + (i + 1))}</label>`,
          )
          .join("");
  const panels = views
    .map(
      ({ label, png, scene }) => `<div class="sprite">
    <p>${escape(label)}</p>
    <div class="scene">${scene
      ? img(scene, readPngSize(scene).width * 4, readPngSize(scene).height * 4, label)
      : img(png, w * 4, h * 4, label)}</div>
    <div class="actual">${img(png, w, h, label)} <small>1×</small></div>
  </div>`,
    )
    .join("");
  const rules =
    selectors &&
    views
      .map(
        (_, i) =>
          `.states:has(input[value="${i}"]:checked) .sprite:nth-child(${i + 1}){display:block}`,
      )
      .join("");
  const source = (bytes: Buffer, title: string) => {
    const size = readPngSize(bytes);
    return `<section><h2>${title}</h2>${img(bytes, size.width, size.height, title)}</section>`;
  };
  return `<style>
.art-card{max-width:970px;overflow-wrap:anywhere}.art-card h1,.art-card h2{font-family:inherit;margin:0 0 12px}
.art-card h1{font-size:26px}.art-card h2{font-size:18px}.art-card section{border-radius:12px}
.art-card .furniture{grid-template-columns:180px 1fr;margin-bottom:16px}
.art-card .states{grid-column:span 1;text-align:center;overflow:auto}
.art-card .picker,.actual{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;align-items:center}
.art-card .picker label{position:relative;padding:6px 12px;background:var(--ground);margin:0;border:2px solid transparent;border-radius:8px;cursor:pointer}
.picker label:has(:checked){border-color:var(--accent)}.picker label:focus-within{outline:1px solid white}
.picker input{position:absolute;opacity:0;inset:0;width:100%;height:100%;margin:0;cursor:pointer}
.art-card img{margin:auto;max-width:100%;height:auto}.picker img{object-fit:contain;max-height:54px}
.art-card .actual{margin-top:12px}.actual img{margin:0}
.sprite{display:${selectors ? "none" : "block"}}.sprite p{color:var(--accent)}
.scene{background:linear-gradient(#273d5a,#526985);padding:14px 0 0;border-radius:8px;overflow:auto}
.scene:after{content:"";display:block;height:20px;border-top:4px solid #bc9056;background:repeating-linear-gradient(90deg,#714630 0 58px,#503426 58px 62px)}
${views[0].scene ? ".scene{background:transparent;padding:0}.scene:after{display:none}" : ""}
.art-card .sources img{max-height:340px;object-fit:contain}
@container(max-width:630px){.art-card .furniture{grid-template-columns:1fr}}
${rules}
</style>
<main class="${icon ? "furniture" : ""}">${icon ? `<section><h2>Inventory icon</h2>${img(icon, 128, 128, "Inventory icon")}<div class="actual">${img(icon, 32, 32, "Inventory icon")} <small>1×</small></div></section>` : ""}
<section class="states"><h2>Placed furniture · ${width} × ${height} tiles</h2>
<div class="picker">${selectors}</div><div>${panels}</div></section></main>
<main class="sources">${original ? source(original, "Original artwork") : ""}${source(asset, "Finished tile sheet")}</main>`;
}

type Terrain = {
  layout?: { repeat?: string; base?: string };
  wall?: boolean;
  icon?: Buffer;
  surface: Buffer;
  shapes: Buffer;
  dirt: Buffer;
  reference?: Buffer;
};

function terrainViews(
  { icon, surface, shapes, dirt, reference, wall, layout }: Terrain,
  raw: Buffer | undefined,
  page: Buffer,
) {
  function panel(title: string, bytes: Buffer, width: number) {
    const size = readPngSize(bytes);
    return `<section><h2>${title}</h2>${img(bytes, width, Math.round((width * size.height) / size.width), title)}</section>`;
  }
  const { width, height } = readPngSize(page);
  const repeat = layout ? layout.repeat : wall ? "2 × 2" : "4 × 4";
  const sheetLabel = wall
    ? `Wall sheet · ${width} × ${height}`
    : layout ? "Tile sheet" : "Tile sheet · page 1 of 16";
  const transition = wall ? "Window opening" : (layout?.base ?? "Dirt") + " transition";
  return `<style>
.art-card{max-width:980px;overflow-wrap:anywhere}
.art-card h1,.art-card h2{font-family:inherit;margin:0}.art-card h1{font-size:25px}.art-card h2{font-size:17px;margin-bottom:12px}
.art-card .block-info{color:var(--accent);margin:4px 0 18px}
.art-card main{margin-bottom:16px;text-align:center}
.art-card section{border-radius:12px}
.art-card img{max-width:100%;height:auto;margin:auto}
.art-card .block-top{grid-template-columns:180px 1fr}
.art-card .block-sources{grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr))}
.art-card .block-sources img{image-rendering:auto}
@container(max-width:610px){.art-card .block-top{grid-template-columns:1fr}}
</style>
<p class="block-info">${repeat ? escape(repeat) + " repeat · " : ""}16 × 16 px per ${wall ? "wall cell" : "tile"} · Offline preview</p>
<main class="${icon ? "block-top" : ""}">${icon ? `<section><h2>Inventory icon</h2>${img(icon, 96, 96, "Inventory icon")}<p>${img(icon, wall ? 32 : 16, wall ? 32 : 16, "Inventory icon at native size")}1×</p></section>` : ""}
${panel(wall ? "Wall connections" : "Tile connections", shapes, 416)}</main>
<main>${panel("Continuous surface", surface, 416)}${panel(escape(transition), dirt, 416)}</main>
<main class="block-sources">${reference ? panel("Reference", reference, 192) : ""}${raw ? panel("Generated texture", raw, 192) : ""}${panel(sheetLabel, page, 192)}</main>`;
}

type FirstFrame = {
  firstFrame: Buffer;
  character: Buffer;
  key: string;
  block: number;
  raw: Buffer;
  transparent: Buffer;
  player?: Buffer;
};

function firstFrameViews(
  pose: FirstFrame,
  original: Buffer | undefined,
  game: Buffer,
) {
  const { width, height } = readPngSize(game);
  const { width: w, height: h } = readPngSize(pose.character);
  const zoom = Math.max(1, Math.min(8, Math.floor(Math.min(230 / w, 195 / h))));
  const figure = (png: Buffer, label: string) => {
    const size = readPngSize(png);
    return `<figure>${img(png, size.width, size.height, label)}<figcaption>${label}</figcaption></figure>`;
  };
  const character = (scale: number, label: string) =>
    `<figure><div class="character" role="img" aria-label="${label}" style="width:${w * scale}px;height:${h * scale}px"></div><figcaption>${label}</figcaption></figure>`;
  const { width: cw, height: ch } = readPngSize(pose.firstFrame);
  return `<style>
.art-card{max-width:1080px;overflow-wrap:anywhere}
.art-card h1,.art-card h2{font-family:inherit;margin:0 0 12px}
.art-card h2{font-size:18px}
.art-card section{border-radius:12px;overflow:auto}
.poses{display:grid;gap:14px}
.poses header,.pose-native,.pictures{display:flex;justify-content:safe center;align-items:center;gap:20px}
.poses header{flex-wrap:wrap}
.poses header{color:var(--accent);justify-content:space-between}
.poses figure{margin:0;display:grid;justify-items:center;align-items:center;gap:10px}
.poses figcaption,.poses small{color:#c2d1e5;font-size:14px}
.pictures figure{flex:1;min-width:0;grid-template-rows:208px auto}
.poses .character{background:var(--character) center/contain no-repeat;image-rendering:pixelated;max-width:100%;max-height:100%}
.pictures img{max-width:100%;max-height:100%;object-fit:contain}
.pictures figure:first-child img{image-rendering:auto;width:100%;height:100%}
.pose-native{align-items:end;overflow:auto;padding:14px;background:#344b61;border-radius:8px;margin-bottom:6px}
.poses .video{text-align:center}
.poses .video label{margin:12px 0 0;cursor:pointer}
.poses .canvas{width:min(100%,${Math.min(460, (300 * cw) / ch)}px);margin:auto;background:repeating-conic-gradient(#2a3849 0 25%,#303f51 0 50%) 0 /24px 24px}
.poses .canvas img{width:100%;height:auto;image-rendering:auto}
.video:has(#key:checked) .canvas{background:${pose.key}}
@container(max-width:540px){.pictures{flex-direction:column}.pictures figure{width:100%}}
</style>
<div class="poses" style="--character:url(data:image/png;base64,${pose.character.toString("base64")})">
<header><strong>First Frame</strong><span>Character ${w} × ${h} px　·　Animation canvas ${width} × ${height} px</span></header>
<section class="pictures">${figure(pose.raw, "Source")}${character(zoom, "Game PNG · " + zoom + "×")}</section>
<section><h2>Game size · 1×</h2><div class="pose-native">
${pose.player ? figure(pose.player, "Player") : ""}${character(1, "Character")}${original ? figure(original, "Reference") : ""}</div>
<small>Offline comparison · ${pose.block} × ${pose.block} px blocks</small></section>
<section class="video"><h2>Video first frame · ${cw} × ${ch} px</h2>
<div class="canvas">${img(pose.transparent, cw, ch, "Video first frame")}</div>
<label><input type="checkbox" id="key"> Show background ${pose.key}</label></section>
</div>`;
}

type MotionStage = {
  baseline?: number;
  stage?: Pick<ItemStage, "world" | "groundY">;
  bottomMargin?: string;
};

type Motion = MotionStage & {
  untrimmed?: boolean;
  source: string;
  width: number;
  height: number;
  ticksPerFrame: number;
  duration: number;
  indices: number[];
  player?: Buffer;
  sourcePreview: Buffer;
};

type SheetMotion = MotionStage & {
  width: number;
  height: number;
  frameCount: number;
  onGround?: boolean;
  duration?: number;
  sequences: { label: string; frames: number[] }[];
  guide?: Buffer;
};

function actionSteps(frames: number[], pose: (i: number) => string) {
  return frames
    .map((i, j) => `${(j * 100) / frames.length}%{${pose(i)}}`)
    .join("");
}

function motionViews(m: Motion | SheetMotion, sheet: Buffer) {
  const { width: w, height: h } = m;
  const indices =
    "indices" in m
      ? m.indices
      : Array.from({ length: m.frameCount }, (_, i) => i);
  const n = indices.length;
  const margin = "untrimmed" in m && m.untrimmed
    ? "<span>Animation canvas · Untrimmed</span>"
    : m.bottomMargin ? `<span>Bottom margin ${escape(m.bottomMargin)} px</span>` : "";
  const duration = m.duration ?? n / 10;
  const zoom = Math.max(1, Math.min(8, Math.floor(Math.min(470 / w, 250 / h))));
  const sprite = (scale: number) =>
    `<div class="motion-sprite" style="width:${w * scale}px;height:${h * scale}px"></div>`;
  // Keep the frame-zero baseline fixed, including when actions change.
  const { stage, baseline = 0 } = m;
  const scenery = stage
    ? `--world:url(data:image/png;base64,${encodePng(stage.world).toString("base64")});--sky:#${stage.world.rgba.toString("hex", 0, 3)};`
    : "";
  const scene = (scale: number, companion?: Buffer) => {
    if ("frameCount" in m && m.onGround === false)
      return `<div style="margin:auto">${sprite(scale)}</div>`;
    const size = companion && readPngSize(companion);
    const offset = baseline * scale;
    const floor = Math.max(offset, Math.min(34, 12 * scale));
    const world = stage
      ? `--world-height:${stage.world.height * scale}px;--world-bottom:${floor - (stage.world.height - stage.groundY) * scale}px;`
      : "";
    return `<div class="ground" style="--baseline:${offset}px;--floor:${floor}px;${world}">${companion && size ? img(companion, size.width, size.height, "guide" in m ? "Guide" : "Player") : ""}${sprite(scale)}</div>`;
  };
  const speeds = [0.5, 1, 2];
  const timing = (count: number, seconds: number) =>
    speeds.map(rate => `<span data-rate="${rate}">${Number((seconds / rate).toFixed(3))} s · ${Number((count * rate / seconds).toFixed(2))} FPS</span>`).join("");
  const radio = (
    name: string,
    value: string,
    caption: string,
    checked = false,
  ) =>
    `<label${name === "pose" && "frameCount" in m && /^\d+$/.test(value) ? ` style="--index:${value}"` : ""}><input type="radio" name="${name}" value="${value}" ${checked ? "checked" : ""}>${caption}</label>`;
  const cells = indices
    .map((source, i) =>
      radio(
        "pose",
        String(i),
        `<span class="thumb" style="aspect-ratio:${w}/${h};background-position:0 ${(100 * i) / Math.max(1, n - 1)}%"></span><b>${i}</b>${"indices" in m ? ` · #${source}` : ""}`,
      ),
    )
    .join("");
  const data = "data:image/png;base64,";
  const style = `<style>
.art-card:has(.motion){max-width:1130px;padding:20px;overflow-wrap:anywhere}
.art-card:has(.motion) :is(h1,h2){font-family:inherit;margin:0 0 12px;line-height:1.2}
.motion{${scenery}--speed:${duration}s;--scene:#394d67;--strip:url("${data + sheet.toString("base64")}");display:grid;gap:14px}
.motion h2{font-size:17px}.motion small,.motion .stats{color:#becde0}
.motion .stats,.motion .controls,.motion .line{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px}
.motion .stats{font-size:14px}.motion .stats b{color:var(--text)}
.motion section{border-radius:14px}.motion .pair{display:grid;gap:14px;grid-template-columns:2fr 3fr}
.motion .screen{background:var(--scene);display:grid;place-items:center;min-height:270px;overflow:auto;border-radius:9px}
.motion video{display:block;width:100%;height:270px;background:#111827}
.motion .source-sample,#page .motion .file-only{display:none}
#page .motion .source-sample{display:grid}
.motion .native-view{display:flex;min-height:90px;border-radius:8px;overflow:auto}
.motion .native-view img,.motion-sprite{flex-shrink:0;max-width:none}
.motion-sprite,.motion .thumb{background-image:var(--strip);background-size:100% ${n * 100}%;background-repeat:no-repeat;image-rendering:pixelated}
.motion-sprite{animation:play-strip var(--speed) steps(${n},end) infinite}
@keyframes play-strip{to{background-position:0 ${(100 * n) / Math.max(1, n - 1)}%}}
.motion .ground{display:flex;align-items:end;justify-content:center;gap:28px;min-width:max-content;align-self:stretch;justify-self:stretch;flex:1;padding:10px 0 var(--floor);image-rendering:pixelated;background:var(--world,none) center bottom var(--world-bottom,0px)/auto var(--world-height,auto) repeat-x,linear-gradient(to top,#694b37 var(--floor),var(--sky,var(--scene)) var(--floor));position:relative}
.motion .ground .motion-sprite{margin-bottom:calc(-1 * var(--baseline))}
.motion .ground::before{content:"";position:absolute;inset:0 0 var(--floor);border-bottom:2px solid #809786;pointer-events:none}
.motion .ground>*{position:relative}
.motion:has([name=light]:checked) .ground{background:var(--scene)}
.motion [data-rate]{display:none}
${speeds.map(rate=>`.motion:has([name=speed][value="${rate}"]:checked) [data-rate="${rate}"]{display:inline}`).join("\n")}
.motion .controls{justify-content:center;margin-top:12px}
.art-card .motion label{display:block;position:relative;cursor:pointer;background:#142034;border:1px solid var(--frame);border-radius:7px;margin:0;padding:6px 12px;color:var(--text)}
.motion label:has(:checked){border-color:var(--accent);color:#94ffe3;background:#174148}
.motion label:focus-within{outline:2px solid var(--accent)}
.motion input{cursor:pointer;position:absolute;inset:0;width:100%;height:100%;opacity:0;margin:0}
.motion:has([name=speed][value="0.5"]:checked){--speed:${2 * duration}s}
.motion:has([name=speed][value="2"]:checked){--speed:${duration / 2}s}
.motion:has([name=light]:checked){--scene:#a9bfd1}
.motion:has([name=pose][value=pause]:checked) .motion-sprite{animation-play-state:paused}
${indices.map((_, i) => `.motion:has([name=pose][value="${i}"]:checked) .motion-sprite{animation:none;background-position:0 ${(100 * i) / Math.max(1, n - 1)}%}`).join("\n")}
.motion .timeline{display:flex;overflow-x:auto;gap:8px;padding:4px 0 10px}
.art-card .motion .timeline label{flex:1 0 92px;font:14px monospace;text-align:center;white-space:nowrap;padding:8px;color:#bed2ec}
.motion .timeline b{color:#8ce5cf}
.motion .thumb{display:block;width:min(100%,${Math.min(128, (84 * w) / h)}px);margin:0 auto 8px}
@container(max-width:780px){.motion .pair{grid-template-columns:1fr}.motion .screen,.motion video{min-height:190px;height:auto;max-height:270px}}
</style>`;
  const controls = `<div class="controls">${radio("pose", "play", "Play", true)}${radio("pose", "pause", "Pause")}${speeds.map((s) => radio("speed", String(s), s + "×", s === 1)).join("")}<label><input type="checkbox" name="light">Light</label></div>`;
  if ("frameCount" in m) {
    const actions = m.sequences.length
      ? m.sequences
      : [{ label: "Animation", frames: indices }];
    // All views and the sheet marker follow one discrete frame index.
    const rules = actions
      .map(({ frames }, i) => {
        const steps = actionSteps(frames, (frame) => `--cell:${frame}`);
        return `.sheet-motion:not(:has([name=action][value="${i}"]:checked)) [data-action="${i}"]{display:none}
@keyframes sheet-${i}{${steps}100%{--cell:${frames[0]}}}
.sheet-motion:has([name=action][value="${i}"]:checked){animation:sheet-${i} calc(${m.duration ?? frames.length / 10}s * var(--rate)) steps(1,end) infinite}`;
      })
      .join("\n");
    const playback = actions.map(({ frames }, i) =>
      `<span data-action="${i}">${timing(frames.length, m.duration ?? frames.length / 10)}</span>`,
    ).join("");
    return `${style}<style>
.sheet-motion{--rate:1;--cell:0}
${rules}
.sheet-motion:has([name=speed][value="0.5"]:checked){--rate:2}
.sheet-motion:has([name=speed][value="2"]:checked){--rate:0.5}
.sheet-motion:has([name=pose][value=pause]:checked){animation-play-state:paused}
.motion.sheet-motion .motion-sprite{animation:none;background-position:0 calc(var(--cell) * ${100 / Math.max(1, n - 1)}%)}
${indices.map((i) => `.motion.sheet-motion:has([name=pose][value="${i}"]:checked){animation:none;--cell:${i}}`).join("\n")}
.sheet-motion .pair{grid-template-columns:repeat(auto-fit,minmax(min(100%,${w * zoom + 34}px),1fr))}
.sheet-motion .screen{max-height:none}
.sheet-motion .pair section:last-child .motion-sprite{transform:scaleX(-1)}
.sheet-motion details{overflow:auto}
.sheet-motion summary{cursor:pointer;color:var(--accent)}
.sheet-motion .original{width:${w}px;height:${h * n}px;background:var(--scene) var(--strip) no-repeat;image-rendering:pixelated;margin:12px auto}
.sheet-motion .original::after{content:"";display:block;height:${h}px;transform:translateY(calc(var(--cell)*100%));box-shadow:inset 0 0 0 2px #ffd354}
.sheet-motion .timeline label{box-shadow:inset 0 0 0 2px color-mix(in srgb,transparent min(100%,calc(abs(var(--cell) - var(--index))*100%)),#ffd354)}
@container(max-width:580px){.sheet-motion .pair{grid-template-columns:1fr}}
</style>
<div class="motion sheet-motion" data-preview-only>
<div class="stats"><b>${n} frames · ${w} × ${h} px</b><span>Sheet ${w} × ${h * n} px</span>${margin}${playback}<span>Animation · ${zoom}×</span></div>
<div class="controls">${actions.map((a, i) => radio("action", String(i), escape(a.label), i === 0)).join("")}</div>
<div class="pair">${["Original", "Mirrored"].map((label) => `<section><h2>${label}</h2><div class="screen">${scene(zoom)}</div></section>`).join("")}</div>
${controls}
<section><h2>Game size · 1×</h2><div class="native-view">${scene(1, m.guide)}</div></section>
<section><h2>Frame</h2><div class="timeline">${cells}</div></section>
<details><summary>Original sprite sheet</summary><div class="original"></div></details>
</div>`;
  }
  const ticks = m.ticksPerFrame;
  return `${style}
<div class="motion" data-preview-only>
<div class="stats"><b>${n} frames · ${w} × ${h} px</b><span>Sheet ${w} × ${h * n} px</span>${margin}<span>${timing(n, duration)}<span> · ${ticks} ticks/frame</span></span></div>
<div class="pair"><section><div class="file-only"><h2>Source video</h2><video controls muted loop playsinline preload="metadata" src="${escape(m.source)}"></video></div>
<div class="source-sample"><h2>Selected source poses</h2><div class="screen"><div class="motion-sprite" style="width:240px;height:240px;--strip:url(data:image/png;base64,${m.sourcePreview.toString("base64")})"></div></div><small>Source video · ${escape(decodeURIComponent(m.source))}</small></div></section>
<section><h2>Animation · ${zoom}×</h2><div class="screen">${scene(zoom)}</div>
${controls}</section></div>
<section><h2>Game size · 1×</h2><div class="native-view">${scene(1, m.player)}</div></section>
<section><div class="line"><h2>Selected frames</h2><small>Game frame · #Source frame</small></div><div class="timeline">${cells}</div></section>
</div>`;
}

type Wearable = {
  sequences?: { label: string; frames: number[] }[];
  groundY?: number;
  worn: { slot: string; name: string; png: Buffer }[];
  strip: Buffer;
  cells: Record<string, number[]>[];
};

// Card playback and the side-by-side APNG use the same poses and timing.
export function wearableActions(worn: Wearable["worn"]) {
  const actions = [
    { label: "Idle", frames: [0], ms: 140 },
    { label: "Walk", frames: Array.from({ length: 13 }, (_, i) => i + 7), ms: 140 },
    { label: "Swing", frames: [1, 2, 3], ms: 140 },
    { label: "Jump", frames: [5], ms: 140 },
  ];
  const wings = worn.some(p => p.slot === "Wings");
  if (wings) actions.push({ label: "Wings", frames: [20, 21, 22, 23], ms: 140 });
  if (worn.some(p => p.slot === "Balloon" && readPngSize(p.png).height === 224))
    actions.push({ label: "Balloon", frames: wings ? [24,25,26,27] : [20,21,22,23], ms: 200 });
  return actions;
}

function wearableViews(bare: Buffer, { worn, strip, cells, sequences, groundY }: Wearable) {
  const mount = !!sequences;
  const { width, height } = readPngSize(bare);
  const options = (name: string, labels: string[], selected: number) =>
    labels
      .map(
        (text, i) =>
          `<label><input type="radio" name="${name}" value="${i}"${selected === i ? " checked" : ""}><span>${text}</span></label>`,
      )
      .join("");
  const actions = sequences?.map(a => ({ ...a, ms: 140 })) ?? wearableActions(worn);
  const hasBalloon = !mount && actions.some(a => a.label === "Balloon");
  const composite = new Set(worn.filter(p => !mount && p.slot !== "Wings" && readPngSize(p.png).width === 360).map(p => p.slot));
  const grid = (slot: string) =>
    mount ? Math.min(cells.length, 6) : composite.has(slot) ? 9 : slot === "Wings" || slot === "Balloon" ? 4 : 5;
  // One CSS timeline drives all three characters and the source sheet markers.
  function pose(i: number) {
    const vars = [`--pose:${i}`];
    for (const { slot } of worn) {
      const cols = grid(slot);
      cells[i][slot].forEach((cell, j) =>
        vars.push(
          `--${slot}${j}:translate(${(cell % cols) * 100}%,${Math.floor(cell / cols) * 100}%)`,
        ),
      );
    }
    return vars.join(";");
  }
  const choice = (value: string | number, label: string, checked = false) =>
    `<label><input type="radio" name="pose" value="${value}"${checked ? " checked" : ""}><span${typeof value === "number" ? ` style="--index:${value}"` : ""}>${label}</span></label>`;
  const selector = (v: string | number) =>
    `.art-card .wear:has(input[name=pose][value="${v}"]:checked)`;
  const actionId = (label: string, i: number) => mount ? "action-" + i : label;
  const motion = actions
    .map(({ label: title, frames, ms }, i) => {
      const label = actionId(title, i);
      const name = "wear-" + label.toLowerCase().replace(" ", "-");
      if (frames.length === 1) return `${selector(label)}{${pose(frames[0])}}`;
      const steps = actionSteps(frames, pose);
      return `@keyframes ${name}{${steps}100%{${pose(frames[0])}}}
${selector(label)}{animation:${name} ${frames.length * ms}ms steps(1,end) infinite}`;
    })
    .join("\n");
  return `<style>
.art-card:has(.wear){max-width:1380px}
.art-card:has(.wear) h1{overflow-wrap:anywhere}
.art-card .wear {--z:2;font-family:system-ui,sans-serif}
.wear .bar,.wear .choice,.wear .part{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
.wear .bar,.wear .part{justify-content:space-between}
.wear .bar{margin:0 0 18px;color:#bacce1;font-size:14px}
.wear .choice label{position:relative;margin:0;cursor:pointer}
.wear input{position:absolute;opacity:0}
.wear span{display:inline-block;min-width:38px;text-align:center;border:1px solid var(--frame);border-radius:6px;padding:5px 10px;color:var(--text)}
.wear input:checked+span{background:var(--accent);color:var(--ground);border-color:var(--accent)}
.wear input:focus-visible+span{outline:2px solid #fff}
.wear .lineup{display:flex;flex-wrap:wrap;gap:10px;margin:14px 0}
.wear figure{margin:0;flex:1 1 calc(${width}px * var(--z));min-width:0;text-align:center}
.wear figcaption{padding:7px;background:var(--panel);border-radius:8px 8px 0 0}
.wear figure div{display:grid;justify-content:safe center;align-items:center;min-height:160px;overflow:auto;background:#a6bed2;border-radius:0 0 8px 8px}${groundY === undefined ? "" : `
.wear figure div{--floor-y:calc(50% + ${groundY - height / 2}px * var(--z));--edge-y:calc(var(--floor-y) + 2px * var(--z));background:linear-gradient(to bottom,#a6bed2 0 var(--floor-y),#809786 var(--floor-y) var(--edge-y),#694b37 var(--edge-y) 100%)}`}
${motion}
${cells.map((_, i) => `${selector(i)}{${pose(i)}}`).join("\n")}
.art-card .wear:has(input[type=checkbox][name=pause]:checked){animation-play-state:paused}
.wear .sprite{display:block;width:calc(${width}px * var(--z));height:calc(${height}px * var(--z));image-rendering:pixelated;background-image:url(data:image/png;base64,${strip.toString("base64")});background-size:${cells.length * 100}% ${mount ? 300 : 200}%;background-position:calc(-${width}px * var(--pose) * var(--z)) 100%}
.wear figure:first-child .sprite{background-position-y:0}
${mount ? ".wear figure:nth-child(2) .sprite{background-position-y:50%}" : ""}
.wear figure:last-child .sprite{transform:scaleX(-1)}
${mount ? "@container (max-width: 940px){.wear figure{flex-basis:max(calc(50% - 5px),calc(" + width + "px * var(--z)))}}" : ""}
.wear .steps{margin:12px 0;gap:4px}
.wear .steps span{min-width:25px;padding:3px 5px;font-size:13px}
.wear .steps span{border-color:color-mix(in srgb,var(--frame) min(100%,calc(abs(var(--pose) - var(--index)) * 100%)),var(--accent))}
${worn.length > 1 ? worn.map(({ slot }, i) => `.wear:not(:has(input[name=part][value="${i}"]:checked)) [data-piece="${slot}"]{display:none}`).join("") : ""}
.wear .grid{display:grid;position:relative;width:max-content;margin:10px auto;image-rendering:pixelated;background:#a6bed2}
.wear .grid i{background-image:var(--sheet);box-shadow:inset 0 0 0 1px #18233455}
.wear .grid em{position:absolute;top:0;left:0;box-shadow:inset 0 0 0 3px #ffce63;pointer-events:none}
.wear .sheet{overflow:auto}
.wear .original{margin:8px auto;background:#a6bed2 var(--sheet) no-repeat;image-rendering:pixelated}
.wear summary{cursor:pointer;color:var(--accent)}
${[1, 2, 4].map((z, i) => `.art-card .wear:has(input[name=zoom][value="${i}"]:checked){--z:${z}}`).join("")}

.wear .part{padding:10px 0;border-bottom:1px solid var(--frame);overflow-wrap:anywhere}
.wear .part small{color:#c4d5e9;margin-left:auto}
.wear h2{font:600 18px system-ui;margin:22px 0 0}
</style>
<div class="wear" data-preview-only>
<div class="bar">${mount ? "Mount" : "Equipment"} · Offline preview<div class="choice">${options("zoom", ["1×", "2×", "4×"], 1)}</div></div>
<div class="choice">${actions.map((a,i) => choice(actionId(a.label,i), escape(a.label), mount ? i === 0 : a.label === "Walk")).join("")}<label><input type="checkbox" name="pause"><span>Pause</span></label></div>
<div class="lineup">${(mount ? ["Unmounted", "Mount", "Right", "Left"] : ["Unequipped", "Right", "Left"]).map((label) => `<figure><figcaption>${label}</figcaption><div><i class="sprite"></i></div></figure>`).join("")}</div>
<div class="choice steps">Frame ${cells.map((_, i) => choice(i, mount || i < 20 ? String(i) : hasBalloon && i >= cells.length - 4 ? "B" + (i % 4) : "W" + (i % 4))).join("")}</div>
<h2>${mount ? "Mount layers" : "Equipment"}</h2>
${
  worn.length > 1
    ? `<div class="choice">${options(
        "part",
        worn.map((p) => p.slot),
        0,
      )}</div>`
    : ""
}
${worn
  .map(({ slot, name, png }) => {
    const { width: w, height: h } = readPngSize(png);
    const wing = slot === "Wings",
      cols = grid(slot);
    const cw = composite.has(slot) ? 40 : w,
      ch = mount ? h / cells.length : wing ? Math.floor(h / 4) : 56;
    const scale = composite.has(slot) || wing ? 1 : 2;
    const size = `width:${cw * scale}px;height:${ch * scale}px`;
    const url = "data:image/png;base64," + png.toString("base64");
    const count = mount ? cells.length : wing ? 4 : Math.ceil(h / ch) * (composite.has(slot) ? cols : 1);
    const gridCells = Array.from({ length: count }, (_, i) => {
      const x = composite.has(slot) ? i % cols : 0,
        y = composite.has(slot) ? Math.floor(i / cols) : i;
      return `<i style="${size};background-repeat:no-repeat;background-size:${w * scale}px ${h * scale}px;background-position:${-x * cw * scale}px ${-y * ch * scale}px"></i>`;
    }).join("");
    const markers = cells[0][slot]
      .map((_, i) => `<em style="${size};transform:var(--${slot}${i})"></em>`)
      .join("");
    return `<div data-piece="${slot}"><div class="part"><b>${slot}</b><small>${w} × ${h}</small></div>
<div class="sheet" data-slot="${slot}" style="--sheet:url(${url})"><div class="grid" style="grid-template-columns:repeat(${cols},auto)">${gridCells}${markers}</div>
<details><summary>Original PNG · ${escape(name)}</summary><div class="original" role="img" aria-label="${escape(name)}" style="width:${w}px;height:${h}px"></div></details></div></div>`;
  })
  .join("")}</div>`;
}

export function renderArtCard(
  name: string,
  original: Buffer | undefined,
  asset: Buffer,
  zoom: number,
  sheet?: {
    views: { name: string; strip: Buffer; loop?: Buffer; timing?: string }[];
    animation?: import("../../.pi/lib/item-animation.ts").ItemAnimation;
    tryOn?: Buffer;
  },
  item?: ItemScenes | null,
  placed?: Furniture | Terrain | FirstFrame | Motion | SheetMotion | Wearable,
): string {
  function preview(bytes: Buffer, title: string, scale: number) {
    const { width, height } = readPngSize(bytes);
    return (
      '<div class="large">' +
      img(bytes, width * scale, height * scale, title) +
      "</div>"
    );
  }
  const placedViews =
    placed &&
    ("worn" in placed
      ? wearableViews(asset, placed)
      : "indices" in placed || "frameCount" in placed
        ? motionViews(placed, asset)
        : "firstFrame" in placed
          ? firstFrameViews(placed, original, asset)
          : "surface" in placed
            ? terrainViews(placed, original, asset)
            : furnitureViews(placed, original, asset));
  const a = sheet?.animation;
  const facts = a
    ? `<p>${escape(a.animation ?? "Custom")} · ${a.frames} frames · ${a.frameWidth} × ${a.frameHeight} px · ${a.gap} px gap after each frame · ${a.ticksPerFrame} ticks per frame · ${a.duration} s per loop · World drop: ${a.world ? "animated" : "static image"}</p>`
    : "";
  const review = sheet
    ? "<h2>State previews</h2><main>" +
      (sheet.tryOn
        ? "<section><h2>Try-on</h2>" +
          preview(sheet.tryOn, "Try-on", zoom) +
          "</section>"
        : "") +
      sheet.views
        .map(
          ({ name, strip, loop, timing }) =>
            "<section><h2>" +
            escape(name) +
            "</h2>" +
            (loop
              ? (a
                  ? '<div class="native">' +
                    img(
                      loop,
                      a.frameWidth,
                      a.frameHeight,
                      name + " native loop",
                    ) +
                    "</div>"
                  : "") +
                preview(loop, name + " loop", zoom) +
                "<p>" +
                escape(timing ?? "") +
                "</p>"
              : "") +
            preview(strip, name + " frames", Math.min(zoom, 2)) +
            "</section>",
        )
        .join("") +
      "</main>"
    : "";

  function iconViews(bytes: Buffer, title: string) {
    const { width: w, height: h } = readPngSize(bytes);
    const view = img(bytes, w, h, title);
    return `<section><h2>${escape(title)}</h2><div class="large">${img(bytes, w * zoom, h * zoom, title)}</div><p>${w} × ${h} · ${zoom}×</p>
  <div class="native"><span>${view}</span><span>${view}</span> 1×</div></section>`;
  }
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(name)}</title><style>
body.art-document{margin:0;background:#111827}
.art-card{--ground:#111827;--panel:#1d2940;--frame:#405570;--accent:#49c6b9;--heading:#f4eddb;--text:#f7f3ee}
.art-card,.art-card *{box-sizing:border-box}.art-card{container-type:inline-size;margin:auto;padding:24px;max-width:1200px;background:var(--ground);color:var(--text);font:16px/1.5 system-ui,sans-serif}
.art-card h1,.art-card h2{color:var(--heading);font-family:serif}.art-card main{display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(min(350px,100%),1fr))}
.art-card section,.art-card textarea{background:var(--panel);border:1px solid var(--frame);padding:16px;min-width:0}
.art-card img{image-rendering:pixelated;display:block}.art-card .large,.art-card .native{overflow:auto}.art-card .native{display:flex;align-items:center;gap:8px}.art-card .native span{padding:8px;background:#eee}.art-card .native span+span{background:#161616}
.art-card label{display:block;color:var(--accent);margin-top:20px}.art-card textarea{width:100%;font:inherit;color:var(--text)}
${
  item === undefined
    ? ""
    : `
.art-card{max-width:960px;padding:clamp(10px,3vw,24px);overflow-wrap:anywhere}
.art-card main:last-of-type section{text-align:center}.art-card .large img{margin:auto;max-width:none}.art-card .native{justify-content:safe center}.art-card .native img{max-width:none}
.art-card thead td{width:24%}
.art-card h1,.art-card h2{margin:0 0 12px;font-family:inherit;line-height:1.2}.art-card h2{font-size:20px}
.art-card h1:before{content:"";display:inline-block;width:8px;height:8px;margin:0 18px 6px 8px;background:#e0fff4;box-shadow:-6px 0 var(--accent),6px 0 var(--accent),0 -6px var(--accent),0 6px var(--accent)}
.art-card .scenes{margin-bottom:24px;padding:clamp(8px,2vw,20px);border-top:3px solid var(--accent)}
.art-card .scenes p{margin:8px 0;color:#c2d1e5;font-size:14px}
.art-card table{width:100%;border-collapse:collapse;table-layout:fixed}
.art-card th,.art-card td{padding:8px;border-bottom:1px solid var(--frame)}
.art-card th{font-size:15px;font-weight:600}.art-card thead th:last-child{color:var(--accent)}
.art-card tbody th{text-align:left}.art-card tbody td{background:#152037}.art-card tbody td+td{border-left:1px solid var(--frame)}
.art-card td img{margin:auto}
.art-card p.notice,.art-card .scenes p.notice{padding:10px;background:#362d26;color:#ffda93;border-left:3px solid #ffc863}
@container(max-width:710px){
.art-card tr{display:grid;grid-template-columns:${original ? "1fr 1fr" : "1fr"}}.art-card thead td{display:none}
.art-card tbody th{grid-column:1/-1;text-align:center;font-size:14px}
.art-card td{padding:6px 0;display:grid;place-items:center}
}
@container(max-width:500px){.art-card td img{width:112px;height:auto;max-width:100%}.art-card td img[width="156"]{width:104px}}
`
}
</style><body class="art-document"><div class="art-card"><h1>${escape(name)}</h1>${placedViews ?? `${facts}${itemViews(item, Boolean(original))}${review}${original && item !== undefined ? "<h2>Sprite comparison</h2>" : sheet ? "<h2>Complete sheets</h2>" : ""}<main>${original ? iconViews(original, "Original") : ""}${iconViews(asset, original ? "Proposal" : "Finished")}</main>`}
<label>What should change?<textarea name="feedback" rows="4"></textarea></label></div></body></html>`;
}

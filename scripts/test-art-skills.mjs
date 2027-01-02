import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import test from 'node:test'

const overview = new URL('../.pi/skills/2d-art/SKILL.md', import.meta.url)
test('Static art separates paid jobs and offline operations', () => {
  const text=read('2d-static')
  for(const word of ['process_2d_asset','generate_2d_asset','map','hue','gradient','mask','cached PNG offline','Confirm each paid request'])assert.ok(text.includes(word),word)
})
test('Static recolors compare modes on one source and support masked examples', () => {
  const calls = examples(read('2d-static')).filter(p => p.action === 'recolor')
  const whole = calls.filter(p => !p.mask)
  assert.deepEqual(whole.map(p => p.mode).sort(), ['gradient', 'hue', 'map'])
  assert.equal(new Set(whole.map(p => p.source)).size, 1)
  assert.equal(new Set(calls.map(p => p.out)).size, calls.length)
  for (const p of calls) {
    assert.match(p.out, /_v\d+\.png$/)
    if (p.mode === 'map') assert.ok(Object.keys(p.map).length)
    if (p.mode === 'hue') assert.ok(p.targetColor)
    if (p.mode === 'gradient') assert.ok(p.gradient.length >= 2)
  }
})
test('Partial recolors use a color map or a mask for shared colors', () => {
  const town = examples(read('2d-town-npc'))
  assert.ok(town.some(p => p.action === 'recolor' && p.mode === 'map' && !p.mask && Object.keys(p.map).length))
  const text = read('2d-static')
  const masked = examples(text).find(p => p.action === 'recolor' && p.mode === 'gradient' && p.mask)
  assert.ok(masked && masked.source !== masked.mask)
  assert.ok(text.includes('mask.save("' + masked.mask + '")'))
})
test('Versioned item recolors use a common source and different destinations', () => {
  const colors = examples(read('2d-item')).filter(p => p.action === 'recolor' && p.type === 'item')
  assert.equal(colors.length, 2)
  assert.equal(colors[0].source, colors[1].source)
  assert.equal(colors[0].out.replace('_v1', '_v2'), colors[1].out)
  assert.notEqual(colors[0].out, colors[1].out)
  assert.notDeepEqual(colors[0].map ?? colors[0].targetColor, colors[1].map ?? colors[1].targetColor)
})
import register from '../.pi/extensions/generate-2d-asset.ts'
import findAsset from '../.pi/extensions/find-game-asset.ts'
import processArt from '../.pi/extensions/process-2d-asset.ts'
import previewArt from '../.pi/extensions/preview-2d-asset.ts'
import { layout } from '../.pi/lib/art-layout.ts'
const routes = {
  npc: ['npc', 'slime', 32, 52],
  'town-npc': ['town_npc', 'guide', 40, 1456],
  projectile: ['projectile', 'bunny', 48, 320],
  equipment: ['equipment', 'coat', 360, 224],
  hair: ['hair', 'hair', 40, 784],
  'player-skin': ['player_skin', 'skin', 40, 1118]
}
const examples = text => [...text.matchAll(/```json\r?\n([\s\S]*?)\r?\n```/g)].map(m => JSON.parse(m[1]))
const read = name => readFileSync(new URL('../' + name + '/SKILL.md', overview), 'utf8')
const pages = ['animation', 'static', 'drawing', 'sheet', 'tile', 'furniture', 'item', 'icon', 'mount', ...Object.keys(routes)]
function checkPage(name) {
  const text = read(name)
  assert.equal(text.match(/^---\r?\nname: ([\w-]+)\r?\ndescription: .+/)?.[1], name)
  assert.doesNotMatch(text, /champion|zodiac|godot/i)
  const prose = text.replace(/^```(?:md|markdown)\r?\n[\s\S]*?^```$/gm, "")
  for (const [, href] of prose.matchAll(/\]\(([^)#]+)/g)) {
    const target = new URL(href, new URL('../' + name + '/SKILL.md', overview))
    if (target.protocol === 'file:') assert.ok(existsSync(target), href)
  }
  return text
}
test('Art overview uses examples to find and compare vanilla references', () => {
  const text = checkPage('2d-art')
  const calls = examples(text)
  assert.ok(calls.some(p => p.action === 'search' && p.query))
  assert.ok(calls.some(p => p.action === 'preview' && p.keys?.length > 1))
  const images = calls.filter(p => p.type === 'image' && !p.action)
  assert.ok(images.some(p => p.source === '<player_attachment_path>' && !p.out))
  assert.ok(images.some(p => p.source === '<player_attachment_path>' && p.out?.startsWith('your_mods/')))
  const poses = calls.filter(p => p.type === 'animation' && !p.action)
  assert.ok(poses.some(p => p.source === '<player_attachment_path>' && p.frame === 0 && p.onGround && !p.out))
  assert.ok(calls.every(p => images.includes(p) || poses.includes(p) || p.action === 'search' || (p.action === 'preview' && p.keys)))
  for (const name of [...pages.map(n => '2d-' + n), 'mod-creator', 'mod-page']) {
    assert.ok(text.includes('](../' + name + '/SKILL.md)'), name)
  }
})
test('Image examples cover optional comparison and ordinary previews', () => {
  for (const skill of ['2d-art', '2d-drawing']) {
    const images = examples(read(skill)).filter(p => p.type === 'image' && !p.action)
    assert.ok(images.some(p => p.compareKey?.startsWith('Images/') && p.source))
    assert.ok(images.some(p => !p.compareKey && p.source))
    assert.ok(images.some(p => !p.key && !p.compareKey))
    for (const p of images.filter(p => p.key)) assert.match(p.key, /^Images\//)
  }
})

test('Art overview covers design approval, integration and review', () => {
  const text = read('2d-art').toLowerCase()
  assert.match(text, /after confirmation, create the artwork/)
  assert.match(text, /separate confirmation of each paid request/)
  for (const skill of ['2d-projectile','2d-npc','2d-town-npc']) {
    assert.ok(read(skill).includes('../2d-animation/SKILL.md'))
  }
  const animation = read('2d-animation')
  assert.match(animation, /approve the starting frame/i)
  const poses = examples(animation)
  assert.ok(poses.some(p => p.type === 'first_frame' && p.action === 'generate'))
  assert.ok(poses.some(p => p.type === 'first_frame' && p.action === 'finish' && p.source))
  for (const term of ['request', 'design', 'confirm', 'paid', 'cancel', 'vanilla key', 'tmodloader',
    'native size', 'silhouette', 'shading', 'pixel scale', 'transparency', 'animation', 'restore', 'validate_mod']) {
    assert.ok(text.includes(term), term)
  }
})
test('Item art explains shared textures', () => {
  const text = read('2d-item')
  const shared = text.split('## Shared textures')[1].split('\n## ')[0].trim()
  assert.match(shared, /Inventory icons, world drops and held items may share the same texture/)
  assert.match(shared, /all three places/)
  assert.match(shared, /\.\.\/2d-icon\/SKILL\.md#inventory-icons/)
  assert.doesNotMatch(shared.replace(/\]\([^)]+\)/g, ']'), /SKILL[.]md|[.]cs\b/)
})
test('Image generation separates vanilla style from player design', () => {
  const art = read('2d-art')
  assert.match(art, /only vanilla Terraria textures\s+as the style reference/i)
  assert.match(art, /`playerRef`.*player/i)
})
test('Item art distinguishes replacements from searches for new references', () => {
  const reference = read('2d-item').split('## Find a reference')[1]?.split('\n## ')[0]
  assert.ok(reference)
  assert.match(reference, /existing item.*original texture/i)
  assert.match(reference, /vanilla item.*`reference`/i)
  assert.match(reference, /higher `score` means a closer name match/)
  const calls = examples(reference)
  assert.ok(calls.some(p=>p.action==='search' && p.query))
  assert.ok(calls.some(p=>p.action==='preview' && p.keys?.length>1))
  assert.ok(calls.some(p=>p.action==='extract' && p.key))
  assert.match(reference, /generate the icon without a reference/)
})
test('Item review covers in-game visuals and stays within art scope', () => {
  const text = read('2d-item').toLowerCase()
  for (const term of ['inventory', 'world', 'held', 'stacked vertically', 'tmodloader']) {
    assert.ok(text.includes(term), term)
  }
  assert.match(text, /\b(playback|loop)\b/)
  assert.doesNotMatch(text, /\b(crafting|recipes?|stacking|locali[sz]\w*|player saves?|save files?)\b/)
})
for (const name of ['mod-creator', '2d-art']) {
  test(name + ' routes new and changed items to item art even for reused textures', () => {
    assert.match(read(name), /^(?=.*\.\.\/2d-item\/SKILL\.md)(?=.*new or changed items)(?=.*reuse game art).*$/m)
  })
}
test('Copying unchanged artwork to src preserves the existing preview', () => {
  const text = read('2d-art').replace(/\s+/g, ' ')
  assert.match(text, /Reuse the Art Card and preview PNG.*preview settings are unchanged/i)
  assert.match(text, /Copying the PNG to `src\/` does not require a new preview/i)
})
test('Item generation shows only the paid generation step', () => {
  const sections = read('2d-item').split(/^## /m)
  const generation = sections.find(s => /^Item art generation\s*$/im.test(s))
  assert.ok(generation, 'Missing item art generation guidance')
  const calls = examples(generation)
  assert.ok(calls.length > 0, 'Missing image generation example')
  for (const call of calls) {
    assert.equal(call.action, 'generate')
    assert.ok(['item','animated_item','food'].includes(call.type))
  }
  assert.match(generation, /\bgenerate_2d_asset\b/)
  assert.match(generation, /\bonly\b[^.]*\bexplicit(?:ly)?\b[^.]*\brequests?\b/i)
  assert.match(generation, /\bpaid\s+(?:confirmation|approval)\b/i)
  assert.doesNotMatch(generation, /process_2d_asset|\bfinish\b/i)
})
test('Only item examples explicitly request a card',()=>{
  for (const p of examples(read('2d-item'))) {
    assert.equal(p.preview, undefined)
    if (!['search','extract'].includes(p.action) && !p.keys) assert.ok(['item','animated_item','food'].includes(p.type))
  }
  for (const p of examples(read('2d-static'))) if(p.action!=='search') assert.equal(p.type,'image')
})
test('Item cards distinguish simulation from client checks',()=>{
 const text=read('2d-item')
 assert.match(text,/Report client observations separately from simulations/)
})
test('Sheet scripts preserve gaps and check real sampling',()=>{
 const text=read('2d-sheet')
 for(const term of ['stride','22 by 24','two gap rows','decodePng','encodePng','assemble','back to front']) assert.ok(text.includes(term),term)
})
test('Terrain block example extracts a vanilla tile sheet by key',()=>{
 const calls=examples(read('2d-tile'))
 const sources=calls.filter(p=>p.action==='extract'&&p.source==='vanilla')
 assert.ok(sources.some(p=>/^Images\/Tiles_\d+$/.test(p.key)&&
   calls.some(q=>q.action==='generate'&&q.type==='block'&&q.reference==='<'+p.key.slice(7)+'_png>')))
})
test('Edited terrain previews use project PNGs without processing actions',()=>{
 const calls=examples(read('2d-tile'))
 assert.ok(!calls.some(p=>p.type==='furniture'))
 for(const type of ['block','grass','wall']){
   const previews=calls.filter(p=>p.type===type && !p.action)
   assert.ok(previews.some(p=>!p.layoutKey),type)
   const recolor=previews.find(p=>p.layoutKey && calls.some(q=>q.action==='recolor' && q.out===p.source))
   assert.match(recolor?.layoutKey ?? '',type==='wall'?/^Images\/Wall_\d+$/:/^Images\/Tiles_\d+$/)
   for(const preview of previews) assert.match(preview.source,/^your_mods\/[^/]+\/\.preview\/.+\.png$/,type)
 }
})
test('furniture examples use the copied TileID for the layout and reserve out for image previews', () => {
  const text = read('2d-furniture')
  const tiles = readFileSync(new URL('../docs/game-data/tiles.tsv', import.meta.url), 'utf8')
  const keys = new Map(tiles.split(/\r?\n/).map(row => row.split('\t')).map(([id, name]) => [name, 'Images/Tiles_' + id]))
  const copies = [...text.matchAll(/TileObjectData\.GetTileData\(TileID\.(\w+), 0\)/g)]
  assert.ok(copies.length)
  for (const [call, tile] of copies) {
    const [preview] = examples(text.slice(text.indexOf(call)))
    assert.equal(preview.type, 'furniture')
    assert.ok(keys.has(tile))
    assert.equal(preview.layoutKey, keys.get(tile))
    assert.equal(preview.tileSize, undefined)
  }
  for (const p of examples(text)) if (!p.action && p.type !== 'image') assert.equal(p.out, undefined)
})

test('Tile and chair layouts retain their distinct strides and heights',()=>{
 assert.match(read('2d-tile'),/16 columns and 15 rows/)
 assert.match(read('2d-furniture'),/row heights are 16 and 18/)
 assert.equal(layout('static',{template:'tile',columns:16,rows:15,step:[18,18],sample:[16,16]},288,270).cells.length,240)
})
for (const name of pages) {
 test('Current tool vocabulary in 2d-'+name,()=>{
 const skill=checkPage('2d-'+name)
 assert.ok(skill.includes('](../2d-art/SKILL.md)'))
 assert.doesNotMatch(skill,/action=(refs|assemble|process|check)|type=(item|static|food)|video=(submit|resume|process)/)
 })
}
for(const [name,[type,template,width,height]] of Object.entries(routes)){
 test('Local sheet layouts remain available for '+name,()=>{
 assert.ok(layout(type,{template},width,height).cells.length)
 assert.ok(read('2d-'+name).includes('2d-sheet'))
 })
}
test('All examples use public tool parameters',()=>{
 const tools={}
 for(const load of [register,processArt,previewArt,findAsset])load({registerTool(t){tools[t.name]=t.parameters.properties??t.parameters}})
 for(const call of ['art', ...pages].flatMap(name=>examples(read('2d-'+name)))){
  const fields=tools[!call.action?'preview_2d_asset':['search','info','extract','batch','preview'].includes(call.action)?'find_game_asset':['generate','finish','resume'].includes(call.action)?'generate_2d_asset':'process_2d_asset']
  for(const key of Object.keys(call))assert.ok(Object.hasOwn(fields,key),key)
  if(call.action==='generate'){
    assert.ok(call.prompt&&call.out)
    if(call.type==='food')assert.ok(!call.reference)
    if(call.type==='video')assert.ok(call.firstFrame)
  }
  if (call.action === 'preview') assert.ok(call.keys?.length || call.type)
  if (!call.action) assert.ok(call.type && call.source && (!call.out || call.type === 'image'))
  if (['recolor', 'pixelate', 'outline', 'animate'].includes(call.action)) assert.ok(call.source && call.out)
  assert.doesNotMatch(call.prompt??'',/Match the framing|Maintain the character design|Keep the baseline/)
 }
})

test('Existing item icons have a card-only example',()=>{
  const calls=examples(read('2d-item')).filter(p=>!p.action)
  assert.deepEqual(calls.map(p=>p.type).sort(),['animated_item','food','item'])
})

test('Vendor instructions match cached video selection and sheet previews', async () => {
  const { VIDEO_FRAME_COUNT } = await import('../.pi/lib/battle-video-decode.ts')
  const usage = readFileSync(new URL('../vendor/ffmpeg/README.md', import.meta.url), 'utf8')
  for (const term of ['type=video', 'action=finish', 'taskId', VIDEO_FRAME_COUNT + ' frames', 'tail-check.png', 'APNG']) {
    assert.ok(usage.includes(term), term)
  }
  assert.doesNotMatch(usage, /type=battle_video|\bGIF\b/i)
  assert.match(readFileSync(new URL('../vendor/unfake/README.md', import.meta.url), 'utf8'), /^# unfake pixel art/)
})
test('The animation example consumes a local PNG and records timing',()=>{
 const effect=examples(read('2d-item')).find(p=>p.action==='animate')
 assert.equal(effect.animation,'twinkle')
 assert.equal(effect.frames,8)
 assert.equal(effect.duration,1)
 assert.ok(effect.out.endsWith('.png'))
})
test('Character animation covers starting frames, optional endings and task recovery',()=>{
 const jobs=examples(read('2d-animation')).filter(p=>p.type==='video')
 const offline=jobs.filter(p=>p.action==='animate')
 assert.ok(offline.some(p=>p.frames===undefined))
 assert.ok(offline.some(p=>Array.isArray(p.frames)&&new Set(p.frames).size<p.frames.length))
 assert.ok(offline.some(p=>p.duration>0))
 assert.ok(read('2d-sheet').includes('combine-actions.mjs'))
 assert.ok(jobs.some(p=>p.firstFrame && !p.lastFrame))
 assert.ok(jobs.some(p=>p.firstFrame && p.lastFrame===p.firstFrame))
 assert.ok(jobs.some(p=>p.action==='resume' && p.taskId && !p.firstFrame))
 assert.ok(!examples(read('2d-town-npc')).some(p=>p.type==='video'))
})

test('equipment examples use the wearable preview slots and include a combined outfit', () => {
  const calls = examples(read('2d-equipment')).filter(p => p.type === 'wearable')
  assert.ok(calls.some(p => p.source.head && p.source.body && p.source.legs))
  assert.ok(calls.every(p => !p.action && Object.values(p.source).every(path => path.endsWith('.png') || /^<Acc_\w+_png>$/.test(path))))
  assert.deepEqual(new Set(calls.flatMap(p => Object.keys(p.source))), new Set(['head','body','legs','back','wings','handsOn','handsOff','front','shoes','waist','shield','neck','face','balloon','beard']))
})

test('General previews cover icons and sheets and do not request output files', () => {
  const calls = examples(read('2d-drawing')).filter(p => !p.action && p.type === 'image')
  assert.ok(calls.length >= 2)
  for (const p of calls) {
    assert.ok(p.source)
    assert.equal(p.out, undefined)
  }
  assert.match(read('2d-art'), /\| `image` \|[^\n]+\| Yes \| Yes \| Yes \|/)
})

test('Appearance, effects, environment and UI examples use game images and offline recoloring', () => {
  const equipment = read('2d-equipment')
  for (const slot of ['HandsOn','HandsOff','Front','Shoes','Waist','Shield','Neck','Face','Balloon','Beard'])
    assert.ok(equipment.includes('Acc_' + slot), slot)
  for (const name of ['2d-hair','2d-player-skin','2d-equipment','2d-projectile','2d-icon','2d-mount','visual-effects','biome','ui']) {
    const calls = examples(read(name))
    assert.ok(calls.some(p => p.action === 'extract' && p.key.startsWith('Images/')), name)
    assert.ok(calls.some(p => p.action === 'recolor' && p.source && p.out && p.type === 'image'), name)
  }
})

test('each art JSON example names its tool directly above the block', () => {
  for (const name of ['2d-art', ...pages.map(p => '2d-' + p), 'biome', 'ui', 'visual-effects']) {
    const doc = read(name)
    for (const match of doc.matchAll(/```json\r?\n([\s\S]*?)\r?\n```/g)) {
      const p = JSON.parse(match[1])
      if (p.target) continue // game inspection
      const tool = !p.action ? 'preview_2d_asset'
        : ['search', 'info', 'extract', 'batch', 'preview'].includes(p.action) ? 'find_game_asset'
        : ['generate', 'finish', 'resume'].includes(p.action) ? 'generate_2d_asset'
        : 'process_2d_asset'
      assert.equal(doc.slice(0, match.index).trimEnd().split('\n').at(-1).trim(), '`' + tool + '`', name + ' ' + match[1])
    }
  }
})

test('ground comparisons use the layout of the previewed artwork', () => {
  for (const name of ['art', 'sheet', 'npc', 'town-npc', 'mount', 'projectile', 'furniture']) {
    const calls = examples(read('2d-' + name)).filter(p => p.onGround)
    assert.ok(calls.length, name)
    for (const p of calls) {
      assert.ok(p.source && !p.out && !p.action)
      assert.equal(p.type, ['furniture', 'mount'].includes(name) ? name : 'animation')
      if (p.type === 'furniture') assert.ok(!p.frames && (p.itemId || p.layoutKey || p.tileSize))
      assert.ok((p.frame ?? 0) >= 0 && (p.frame ?? 0) < (p.frames ?? 1))
    }
  }
})

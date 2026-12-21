import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import "../editors/world_editor/materials.js";
import "../editors/world_editor/palette.js";

const { filterMaterials, availableMaterials, materialName } = globalThis.TerrariaPalette;
const catalog = globalThis.TerrariaMaterials;

test("generated swatches match the checked-in source tables", () => {
  execFileSync(process.execPath, ["scripts/build-world-materials.mjs", "--check"]);
  for (const entries of Object.values(catalog)) {
    for (const { color } of entries) assert.match(color, /^(#[0-9a-f]{6}|transparent)$/);
  }
  assert.equal(catalog.tile.find(({ id }) => id === 0).color, "#976b4b");
  assert.deepEqual(catalog.liquid.map(({ key }) => key), ["Water", "Lava", "Honey", "Shimmer"]);
});

test("worker editability bounds the swatches, with tile zero distinct from wall one", () => {
  const materials = availableMaterials({ tile: [[0, "Dirt Block", "\u571f\u5757"]], wall: [[1]], liquid: [[4]] });
  assert.deepEqual(materials.tile.map(({ id }) => id), [0]);
  assert.deepEqual(materials.wall.map(({ id }) => id), [1]);
  assert.deepEqual(materials.liquid.map(({ id }) => id), [4]);
  assert.deepEqual(availableMaterials(null), { tile: [], wall: [], liquid: [] });
});

test("search accepts a name, key or exact numeric ID", () => {
  for (const query of ["gray brick", "\u7070\u7816", "GrayBrick", " 38 ", "#38"]) {
    assert.ok(filterMaterials(catalog.tile, query).some(({ id }) => id === 38), query);
  }
  assert.deepEqual(filterMaterials(catalog.tile, "38").map(({ id }) => id), [38]);
  assert.equal(materialName(catalog.liquid[1], "zh-TW"), "\u5ca9\u6f3f");
});

test("unchanged enabled state leaves existing buttons alone and newly rendered swatches inherit it", (t) => {
  let writes = 0;
  function element() {
    return {
      value: "tile", children: [], dataset: {}, style: { setProperty() {} },
      set disabled(value) { this.isDisabled = value; writes++; },
      setAttribute() {}, addEventListener() {},
      closest: () => ({ classList: { toggle() {} } }),
      append(...children) { this.children.push(...children); },
      replaceChildren(fragment) { this.children = fragment.children; },
    };
  }

  const elements = new Map();
  function getElementById(id) {
    if (!elements.has(id)) elements.set(id, element());
    return elements.get(id);
  }
  const previousDocument = globalThis.document;
  globalThis.document = {
    getElementById, createElement: element, createDocumentFragment: element,
    querySelectorAll: () => [],
  };
  t.after(() => {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  });
  getElementById("palette-search").value = "";
  const palette = globalThis.TerrariaPalette.create();
  palette.setMaterials({ tile: [[0]] });
  const swatches = getElementById("material-list");
  assert.equal(swatches.children[0].isDisabled, true);
  palette.setEnabled(true);
  assert.equal(swatches.children[0].isDisabled, false);

  const previous = writes;
  palette.setEnabled(true);
  assert.equal(writes, previous);

  palette.setMaterials({ tile: [[1]] });
  assert.equal(swatches.children[0].isDisabled, false);
  palette.setEnabled(false);
  assert.equal(swatches.children[0].isDisabled, true);
  const disabledWrites = writes;
  palette.setEnabled(false);
  assert.equal(writes, disabledWrites);
});

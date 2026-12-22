import { readFileSync } from "node:fs";

const items = readItemSlots();

function readItemSlots() {
  const url = new URL("../../docs/game-data/items.tsv", import.meta.url);
  const [header, ...rows] = readFileSync(url, "utf8").trimEnd().split(/\r?\n/);
  const columns = header.split("\t");
  const [id, head, body, legs] = ["id", "headSlot", "bodySlot", "legSlot"].map(name => columns.indexOf(name));
  return new Map(rows.map(row => {
    const values = row.split("\t");
    return [Number(values[id]), { head: Number(values[head]), body: Number(values[body]), legs: Number(values[legs]) }];
  }));
}

// Vanilla equip sets in PlayerVariantID and ArmorIDs, tModLoader build 27054496.
const maleVariants = new Set([0, 1, 2, 3, 8, 10]);
const fullHair = new Set([
  10, 12, 28, 42, 62, 97, 106, 113, 116, 119, 133, 138, 139, 163, 178, 181, 191, 198,
  217, 218, 220, 222, 224, 225, 228, 229, 230, 232, 235, 238, 242, 243, 244, 245, 272, 273, 274, 277,
]);
const hatHair = new Set([
  13, 14, 15, 16, 18, 21, 24, 25, 26, 29, 40, 44, 51, 56, 59, 60, 63, 64, 65, 67, 68, 69,
  81, 92, 94, 95, 100, 114, 121, 126, 130, 136, 140, 143, 145, 158, 159, 161, 182, 184, 190, 195,
  215, 216, 219, 223, 226, 227, 231, 233, 234, 262, 263, 264, 265, 267, 275, 279, 280, 281,
]);
const backHairWithoutHeadgear = new Set([0, 23, 259]);
const headHiding = new Set([38, 135, 269]);
const headUsingSkinColor = new Set([274, 277]);
const tallHats = new Set([14, 56, 69, 114, 158, 180]);
const topSkinHidingBodies = new Set([21, 22, 82, 83, 93]);
const bottomSkinHidingLegs = new Set([20, 21]);
const legsOverridingSkin = new Set([67, 106, 138, 140, 143, 217, 222, 226, 228]);
const handExposingBodies = new Set([
  10, 11, 12, 13, 14, 15, 16, 20, 36, 38, 39, 40, 41, 42, 43, 44, 45, 50, 52, 53, 57, 58,
  59, 60, 61, 62, 63, 64, 68, 74, 76, 77, 78, 81, 85, 86, 87, 88, 98, 99, 100, 103, 104, 165,
  166, 167, 168, 169, 171, 180, 181, 182, 183, 184, 185, 186, 187, 188, 189, 191, 192, 196, 197,
  198, 199, 202, 203, 209, 210, 211, 213,
]);

// Player.SetMatch can replace legs with the visible shirt's lower half before adjusting gender.
const lowerBodyExtensions = new Map([
  [15, 88], [36, 89], [41, 97], [42, 90], [58, 91], [59, 92], [60, 93], [61, 94], [62, 95],
  [63, 96], [77, 121], [88, 168], [90, 166], [93, 165], [180, 115], [181, 116], [191, 131],
  [213, 187], [215, 189], [219, 196], [221, 199], [223, 204], [231, 214], [232, 215], [233, 216], [241, 229],
]);
const maleLowerBodyExtensions = new Map([[165, 118], [166, 119], [167, 101], [183, 136]]);
const femaleLowerBodyExtensions = new Map([[165, 99], [166, 100], [167, 102], [183, 123]]);
const maleLegVariants = new Map([[57, 137], [83, 117], [84, 120], [132, 135], [154, 155], [158, 157]]);
const femaleLegVariants = new Map([
  [146, 147], [180, 179], [184, 183], [191, 192], [193, 194], [197, 198], [203, 202], [208, 207],
  [219, 220], [232, 233],
]);

function selectArmor(armor, position, part, warnings) {
  // Player.PlayerFrame takes a usable social slot over the functional slot.
  for (const source of ["vanity", "armor"]) {
    const index = source === "vanity" ? position + 10 : position;
    const item = armor.find(entry => entry?.slot === index);
    if (!item || (item.stack ?? 1) <= 0) continue;
    const equip = item.mod ? undefined : items.get(item.id);
    if (!equip) {
      if (item.mod) {
        const modItem = item.name ? `${item.mod}/${item.name}` : item.mod;
        warnings.push(`Skipped ${part} ${source} item ${modItem} (modded).`);
      } else if (item.id > 0) {
        warnings.push(`Skipped ${part} ${source} item ${item.id} (unknown item ID).`);
      }
      continue;
    }
    if (equip[part] >= 0) return { itemId: item.id, slot: equip[part], source };
  }
  return null;
}

/** Map the saved equipment to vanilla textures and idle player draw flags. */
export function resolveGear({ armor = [], skinVariant = 0 } = {}) {
  const warnings = [];
  const head = selectArmor(armor, 0, "head", warnings);
  const body = selectArmor(armor, 1, "body", warnings);
  let legs = selectArmor(armor, 2, "legs", warnings);
  const male = maleVariants.has(skinVariant);
  const bodySlot = body?.slot ?? 0;
  const extensions = male ? maleLowerBodyExtensions : femaleLowerBodyExtensions;
  let extension = extensions.get(bodySlot) ?? lowerBodyExtensions.get(bodySlot);
  if (bodySlot === 81 && legs?.slot === 0) extension = 169;
  if (extension !== undefined) legs = { ...body, slot: extension };
  if (legs) {
    const variants = male ? maleLegVariants : femaleLegVariants;
    legs.slot = variants.get(legs.slot) ?? legs.slot;
    legs.texture = legs.slot > 0 ? `Armor_Legs_${legs.slot}` : null;
  }
  if (head) {
    if (head.slot === 201 && !male) head.slot = 202;
    head.texture = head.slot > 0 ? `Armor_Head_${head.slot}` : null;
  }
  if (body) {
    body.composite = bodySlot <= 106 || (bodySlot >= 165 && bodySlot <= 247);
    body.texture = null;
    body.armsTexture = null;
    if (bodySlot > 0) {
      const separateBody = male ? `Armor_Body_${bodySlot}` : `Female_Body_${bodySlot}`;
      body.texture = body.composite ? `Armor/Armor_${bodySlot}` : separateBody;
      if (!body.composite) body.armsTexture = `Armor_Arm_${bodySlot}`;
    }
  }

  const headSlot = head?.slot ?? -1;
  const legsSlot = legs?.slot ?? 0;
  let hairMode = "hide";
  if (headSlot <= 0 || fullHair.has(headSlot)) hairMode = "full";
  else if (hatHair.has(headSlot)) hairMode = "hat";
  return {
    head,
    body,
    legs,
    features: {
      hideHead: headHiding.has(headSlot),
      hairMode,
      backHairWithoutHeadgear: backHairWithoutHeadgear.has(headSlot),
      headUsesSkinColor: headUsingSkinColor.has(headSlot),
      tallHat: tallHats.has(headSlot),
      hideTopSkin: topSkinHidingBodies.has(bodySlot),
      hideBottomSkin: bodySlot === 93 || bottomSkinHidingLegs.has(legsSlot),
      bottomOverridden: legsOverridingSkin.has(legsSlot),
      missingArm: bodySlot !== 83,
      missingHand: bodySlot === 0 || handExposingBodies.has(bodySlot),
      hideCompositeShoulders: false,
      frontShoulderOverArm: bodySlot !== 190,
      robe: extension !== undefined && bodySlot !== 166,
    },
    warnings,
  };
}

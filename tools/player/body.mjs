const FRAME_WIDTH = 40;
const FRAME_HEIGHT = 56;
const PANEL_WIDTH = 59;
const PANEL_HEIGHT = 58;
const HEADROOM = 8;
// UICharacter.GetPlayerPosition and PlayerDrawLayers put frame zero here.
const FRAME_LEFT = 9;
const FRAME_TOP = HEADROOM - 2;

const WHITE = [255, 255, 255];
const MALE_VARIANTS = new Set([0, 1, 2, 3, 8, 10]);
const CLOTHING_PIECES = new Set([4, 6, 8, 11, 12, 13, 14]);
const SEX_SPECIFIC_SKIN_PIECES = new Set([3, 5, 7, 9, 10]);
const DISPLAY_DOLL_PIECES = new Set([0, 2, 3, 5, 7, 9, 10]);
// HairID.Sets.DrawBackHair from the installed vanilla build.
const BACK_HAIR = new Set([
  6, 51, 52, 53, 54, 55, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 78, 79,
  80, 81, 82, 83, 84, 85, 86, 87, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99,
  101, 102, 103, 105, 106, 107, 108, 109, 110, 111, 113, 114, 115, 133, 134,
  146, 162,
]);

// PlayerDataInitializer shares textures between clothes variants and the two starters.
function playerTexture(variant, piece) {
  if (variant >= 10) {
    const dollVariant = variant === 11 && SEX_SPECIFIC_SKIN_PIECES.has(piece) ? 11 : 10;
    return `Player_${dollVariant}_${DISPLAY_DOLL_PIECES.has(piece) ? piece : 2}`;
  }
  if (CLOTHING_PIECES.has(piece)) return `Player_${variant}_${piece}`;
  const starter = !MALE_VARIANTS.has(variant) && SEX_SPECIFIC_SKIN_PIECES.has(piece) ? 4 : 0;
  return `Player_${starter}_${piece}`;
}

function tint(hex) {
  const rgb = Number.parseInt(hex.slice(1), 16);
  return [rgb >>> 16, (rgb >>> 8) & 255, rgb & 255];
}

function stamp(canvas, texture, color, { col = 0, row = 0, width = FRAME_WIDTH, height = FRAME_HEIGHT, dx = 0, dy = 0 } = {}) {
  const sourceX = col * FRAME_WIDTH;
  const sourceY = row * FRAME_HEIGHT;
  const left = FRAME_LEFT + dx;
  const top = FRAME_TOP + dy;

  for (let y = Math.max(0, -top); y < Math.min(height, texture.height - sourceY, canvas.height - top); y++) {
    for (let x = Math.max(0, -left); x < Math.min(width, texture.width - sourceX, canvas.width - left); x++) {
      const src = ((sourceY + y) * texture.width + sourceX + x) * 4;
      const srcAlpha = texture.rgba[src + 3];
      if (!srcAlpha) continue;
      const dst = ((top + y) * canvas.width + left + x) * 4;
      const behind = canvas.rgba[dst + 3] * (255 - srcAlpha) / 255;
      const alpha = srcAlpha + behind;
      for (let channel = 0; channel < 3; channel++) {
        const foreground = texture.rgba[src + channel] * color[channel] / 255;
        canvas.rgba[dst + channel] = Math.round(
          (foreground * srcAlpha + canvas.rgba[dst + channel] * behind) / alpha,
        );
      }
      canvas.rgba[dst + 3] = Math.round(alpha);
    }
  }
}

function helmetFrame(slot, hair, tallHat) {
  if (slot === 270) return { dx: -10, width: 42 };
  if (slot === 268) return { dy: -6 };
  if (slot === 275) return { dy: -4 };
  if ((slot === 222 || slot === 272) && [15, 76, 108].includes(hair)) return { dy: 4 };
  return tallHat ? { height: 48 } : undefined;
}

// PlayerDrawSet.CreateCompositeData. Arm and shoulder cells are not sequential poses.
export function bodyPose(i, female = 0) {
  const col = [2,3,4,5,6,2,3,4,4,4,4,3,3,3,5,6,6,5,3,3][i];
  const row = i >= 5 ? 1 : 0;
  const dy = [7,8,9,14,15,16].includes(i) ? -2 : 0;
  return {
    torso: { col: i === 5 ? 1 : 0, row: female, dy },
    backShoulder: { col: 1, row: 1 + female, dy },
    backArm: { col, row: row + 2, dy },
    frontShoulder: { col: 0, row: 1 + female, dy },
    frontArm: { col, row, dy },
  };
}

export async function renderBody(summary, gear, read, pose = 0, legRow = pose < 5 ? 0 : pose) {
  const { head, body, legs, features = {} } = gear;
  const [helmet, torsoArmor, armArmor, legArmor] = await Promise.all(
    [head?.texture, body?.texture, body?.armsTexture, legs?.texture].map(
      (name) => name ? read(name) : null,
    ),
  );
  const { hair, skinVariant: variant } = summary;
  const skin = tint(summary.skinColor);
  const hairColor = tint(summary.hairColor);
  const undershirt = tint(summary.underShirtColor);
  const shirt = tint(summary.shirtColor);

  const canvas = {
    width: PANEL_WIDTH,
    height: PANEL_HEIGHT + HEADROOM,
    rgba: Buffer.alloc(PANEL_WIDTH * (PANEL_HEIGHT + HEADROOM) * 4),
  };
  const layers = [];
  const draw = (texture, color = WHITE, crop) => layers.push({ texture, color, crop });
  const player = (piece, color, crop) =>
    draw(playerTexture(variant, piece), color, crop ?? { row: [10,11,12].includes(piece) ? legRow : piece === 15 ? 0 : pose });
  const composite = !torsoArmor || body.composite;
  const female = MALE_VARIANTS.has(variant) ? 0 : 2;
  const { torso, backShoulder, backArm, frontShoulder, frontArm } = bodyPose(pose, female);
  const hidesTopSkin = (torsoArmor || legArmor) && features.hideTopSkin;
  const hidesBottomSkin = (torsoArmor || legArmor) && features.hideBottomSkin;
  const missingArm = features.missingArm;
  const missingHand = features.missingHand;
  const frontShoulderOverArm = features.frontShoulderOverArm !== false && ![1, 2, 5].includes(pose);
  const hairMode = helmet ? features.hairMode : "full";
  const longHair = BACK_HAIR.has(hair);
  const hairOffset = {
    // PlayerDrawSet.SetupHairFrames starts the hair sheet at walk frame 6.
    row: Math.max(0, pose - 6),
    dx: hair === 164 ? -2 : 0,
    dy: hair === 163 && hairMode !== "hat" ? -2 : 0,
  };
  const fullHair = `Player_Hair_${hair + 1}`;
  const hatHair = `Player_HairAlt_${hair + 1}`;
  const frontHairCrop = { ...hairOffset, height: longHair ? 26 : FRAME_HEIGHT };

  if (longHair) {
    if (hairMode === "full" || features.backHairWithoutHeadgear) {
      draw(fullHair, hairColor, hairOffset);
    } else if (hairMode === "hat") {
      draw(hatHair, hairColor, hairOffset);
    }
  }
  const accessory = (name, frame = { row: pose }) => {
    const image = gear.accessories?.[name];
    if (image) draw(image, WHITE, frame);
  };
  const hand = (name, frame) => {
    if (gear.accessories?.[name]?.width === 360) accessory(name, frame);
  };
  if (!hidesTopSkin) player(3, skin, composite ? torso : undefined);
  if (!hidesBottomSkin && !(legArmor && features.bottomOverridden)) player(10, skin);

  if (composite) {
    if (torsoArmor) {
      if (missingArm && !hidesTopSkin) {
        player(7, skin, backArm);
        player(5, skin, backArm);
      }
      if (!features.hideCompositeShoulders) draw(torsoArmor, WHITE, backShoulder);
      draw(torsoArmor, WHITE, backArm);
      if (missingHand && !missingArm && !hidesTopSkin) {
        player(7, skin, backArm);
        player(5, skin, backArm);
      }
    } else {
      if (!hidesTopSkin) {
        player(7, skin, backArm);
        player(5, skin, backArm);
      }
      player(8, undershirt, backArm);
      player(13, shirt, backArm);
    }
  }
  hand("handsOff", backArm);
  if (legArmor) {
    if (legs.slot !== 169) draw(legArmor, WHITE, { row: legRow, dx: legs.slot === 226 ? -6 : 0 });
  } else {
    player(11, tint(summary.pantsColor));
    player(12, tint(summary.shoeColor));
  }
  accessory("shoes", { row: legRow });
  if (!torsoArmor && [3, 7, 8].includes(variant)) player(14, shirt);

  if (torsoArmor) {
    draw(torsoArmor, WHITE, composite ? torso : undefined);
    if (!composite && missingHand) player(5, skin);
  } else {
    for (const frame of [backShoulder, torso]) {
      player(4, undershirt, frame);
      player(6, shirt, frame);
    }
  }

  if (gear.accessories?.handsOff?.width !== 360) accessory("handsOff");
  accessory("waist", { row: legRow });
  accessory("neck");
  if (!helmet || !features.hideHead) {
    player(0, skin);
    player(1, WHITE);
    player(2, tint(summary.eyeColor));
    // The right-facing idle player uses the first (open) eye frame.
    player(15, skin);
  }
  const drawHelmet = () => draw(
    helmet,
    features.headUsesSkinColor ? skin : WHITE,
    { row: pose, ...helmetFrame(head.slot, hair, features.tallHat) },
  );
  if (helmet && hairMode === "full") drawHelmet();
  if (hairMode === "full") draw(fullHair, hairColor, frontHairCrop);
  if (hairMode === "hat") draw(hatHair, hairColor, frontHairCrop);
  if (helmet && hairMode !== "full") drawHelmet();
  accessory("beard");
  accessory("face");
  // PlayerDrawLayers splits front accessories at the center of the frame.
  accessory("front", { row: pose, col: 0.5, width: 20, dx: 20 });
  accessory("shield", { row: pose, width: gear.accessories?.shield?.width });

  if (composite) {
    const frontFrames = frontShoulderOverArm
      ? [frontArm, frontShoulder]
      : [frontShoulder, frontArm];
    for (const frame of frontFrames) {
      if (torsoArmor) {
        if (frame === frontArm && !hidesTopSkin && missingHand) {
          if (missingArm) player(7, skin, frame);
          player(9, skin, frame);
        }
        if (frame === frontArm || !features.hideCompositeShoulders) draw(torsoArmor, WHITE, frame);
      } else {
        if (!hidesTopSkin) player(7, skin, frame);
        player(8, undershirt, frame);
        player(13, shirt, frame);
        if (frame === frontShoulder) player(6, shirt, frame);
      }
    }
  } else {
    if (missingHand) {
      if (missingArm) player(7, skin);
      player(9, skin);
    }
    if (armArmor) draw(armArmor);
  }

  if (gear.accessories?.handsOn?.width === 360) hand("handsOn", frontArm);
  else accessory("handsOn");
  accessory("front", { row: pose, width: 20 });

  const stems = [...new Set(layers.map(({ texture }) => texture).filter((texture) => typeof texture === "string"))];
  const textures = new Map(await Promise.all(stems.map(async (stem) => {
    const image = await read(stem);
    if (!image) throw new Error(`MISSING_PORTRAIT_TEXTURE: ${stem}`);
    return [stem, image];
  })));
  for (const { texture, color, crop } of layers) {
    const image = textures.get(texture) ?? texture;
    gear.onLayer?.(image, crop);
    stamp(canvas, image, color, crop);
  }
  return canvas;
}

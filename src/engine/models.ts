import * as THREE from 'three';
import { getItemDef } from '../game/items';
import type { ItemId, MobType, VillageStyle, VillagerProfession } from '../game/types';

export interface ArticulatedEntity {
  group: THREE.Group;
  head: THREE.Object3D;
  body: THREE.Object3D;
  leftArm?: THREE.Object3D;
  rightArm?: THREE.Object3D;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  backLeftLeg?: THREE.Object3D;
  backRightLeg?: THREE.Object3D;
  heldMesh?: THREE.Mesh;
  nameSprite?: THREE.Sprite;
  flashMaterials: THREE.MeshLambertMaterial[];
}

function makeNameSprite(name: string, color: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.font = 'bold 28px "Plus Jakarta Sans", sans-serif';
  const textW = Math.min(230, ctx.measureText(name).width + 26);
  const bx = (256 - textW) / 2;
  ctx.fillStyle = 'rgba(18, 22, 28, 0.78)';
  ctx.fillRect(bx, 12, textW, 40);
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.strokeRect(bx, 12, textW, 40);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 16), 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.6, 0.4, 1);
  sprite.position.set(0, 2.28, 0);
  return sprite;
}

function addFaceEyes(
  head: THREE.Object3D,
  eyeColor: number,
  size = 0.08,
  z = -0.255,
  y = 0.04,
  spread = 0.11,
) {
  const mat = new THREE.MeshBasicMaterial({ color: eyeColor });
  const geo = new THREE.BoxGeometry(size, size * 0.85, 0.02);
  const left = new THREE.Mesh(geo, mat);
  left.position.set(-spread, y, z);
  const right = new THREE.Mesh(geo, mat);
  right.position.set(spread, y, z);
  head.add(left, right);
}

export function createPlayerModel(name: string, shirtColorHex: string): ArticulatedEntity {
  const group = new THREE.Group();
  const flashMaterials: THREE.MeshLambertMaterial[] = [];

  const skinMat = new THREE.MeshLambertMaterial({ color: 0xe3b996 });
  const hairMat = new THREE.MeshLambertMaterial({ color: 0x3b2a1d });
  const shirtMat = new THREE.MeshLambertMaterial({ color: shirtColorHex });
  const pantsMat = new THREE.MeshLambertMaterial({ color: 0x2f436e });
  flashMaterials.push(skinMat, shirtMat, pantsMat);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.72, 0.26), shirtMat);
  body.position.set(0, 1.06, 0);
  body.castShadow = true;
  group.add(body);

  const head = new THREE.Group();
  head.position.set(0, 1.66, 0);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.48), skinMat);
  skull.castShadow = true;
  head.add(skull);
  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.5), hairMat);
  hair.position.set(0, 0.19, 0);
  head.add(hair);
  addFaceEyes(head, 0x24305c, 0.08, -0.25, 0.02, 0.11);
  group.add(head);

  const armGeo = new THREE.BoxGeometry(0.2, 0.68, 0.2);
  armGeo.translate(0, -0.28, 0);
  const leftArm = new THREE.Mesh(armGeo, shirtMat);
  leftArm.position.set(-0.35, 1.38, 0);
  leftArm.castShadow = true;
  const rightArm = new THREE.Mesh(armGeo, shirtMat);
  rightArm.position.set(0.35, 1.38, 0);
  rightArm.castShadow = true;
  group.add(leftArm, rightArm);

  const heldMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.26, 0.26),
    new THREE.MeshLambertMaterial({ color: 0xffffff }),
  );
  heldMesh.position.set(0, -0.58, -0.18);
  heldMesh.visible = false;
  rightArm.add(heldMesh);

  const legGeo = new THREE.BoxGeometry(0.22, 0.72, 0.22);
  legGeo.translate(0, -0.36, 0);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.13, 0.72, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.13, 0.72, 0);
  rightLeg.castShadow = true;
  group.add(leftLeg, rightLeg);

  const nameSprite = makeNameSprite(name, shirtColorHex);
  group.add(nameSprite);

  return {
    group,
    head,
    body,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    heldMesh,
    nameSprite,
    flashMaterials,
  };
}

export function updateHeldItemVisual(entity: ArticulatedEntity, itemId: ItemId | null) {
  if (!entity.heldMesh) return;
  if (!itemId) {
    entity.heldMesh.visible = false;
    return;
  }
  const def = getItemDef(itemId);
  if (!def) {
    entity.heldMesh.visible = false;
    return;
  }
  entity.heldMesh.visible = true;
  (entity.heldMesh.material as THREE.MeshLambertMaterial).color.set(def.color);
  if (def.toolKind) {
    entity.heldMesh.scale.set(0.35, 1.85, 0.35);
    entity.heldMesh.rotation.set(-Math.PI * 0.22, 0, 0);
  } else {
    entity.heldMesh.scale.set(1, 1, 1);
    entity.heldMesh.rotation.set(0, 0, 0);
  }
}

export function createMobModel(
  type: MobType,
  opts?: { biomeStyle?: VillageStyle; profession?: VillagerProfession },
): ArticulatedEntity {
  const group = new THREE.Group();
  const flashMaterials: THREE.MeshLambertMaterial[] = [];

  if (type === 'zombie') {
    const skin = new THREE.MeshLambertMaterial({ color: 0x5c8c4a });
    const shirt = new THREE.MeshLambertMaterial({ color: 0x3b7c85 });
    const pants = new THREE.MeshLambertMaterial({ color: 0x3d3b66 });
    flashMaterials.push(skin, shirt, pants);

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.72, 0.26), shirt);
    body.position.set(0, 1.06, 0);
    body.castShadow = true;
    const head = new THREE.Group();
    head.position.set(0, 1.66, 0);
    head.add(new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.48), skin));
    addFaceEyes(head, 0x1a2614, 0.085, -0.25, 0.02, 0.11);

    const armGeo = new THREE.BoxGeometry(0.2, 0.68, 0.2);
    armGeo.translate(0, -0.28, 0);
    const leftArm = new THREE.Mesh(armGeo, skin);
    leftArm.position.set(-0.35, 1.38, 0);
    leftArm.rotation.x = Math.PI * 0.46;
    const rightArm = new THREE.Mesh(armGeo, skin);
    rightArm.position.set(0.35, 1.38, 0);
    rightArm.rotation.x = Math.PI * 0.46;

    const legGeo = new THREE.BoxGeometry(0.22, 0.72, 0.22);
    legGeo.translate(0, -0.36, 0);
    const leftLeg = new THREE.Mesh(legGeo, pants);
    leftLeg.position.set(-0.13, 0.72, 0);
    const rightLeg = new THREE.Mesh(legGeo, pants);
    rightLeg.position.set(0.13, 0.72, 0);

    group.add(body, head, leftArm, rightArm, leftLeg, rightLeg);
    return { group, head, body, leftArm, rightArm, leftLeg, rightLeg, flashMaterials };
  }

  if (type === 'skeleton') {
    const bone = new THREE.MeshLambertMaterial({ color: 0xe3dfd2 });
    const bowMat = new THREE.MeshLambertMaterial({ color: 0x6e4b2b });
    flashMaterials.push(bone);

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.7, 0.18), bone);
    body.position.set(0, 1.05, 0);
    body.castShadow = true;

    const head = new THREE.Group();
    head.position.set(0, 1.64, 0);
    head.add(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), bone));
    addFaceEyes(head, 0x1c1c1e, 0.095, -0.24, 0.02, 0.11);

    const armGeo = new THREE.BoxGeometry(0.12, 0.68, 0.12);
    armGeo.translate(0, -0.28, 0);
    const leftArm = new THREE.Mesh(armGeo, bone);
    leftArm.position.set(-0.3, 1.36, 0);
    leftArm.rotation.x = Math.PI * 0.42;
    const rightArm = new THREE.Mesh(armGeo, bone);
    rightArm.position.set(0.3, 1.36, 0);
    rightArm.rotation.x = Math.PI * 0.42;

    const bow = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.56, 0.12), bowMat);
    bow.position.set(0, -0.5, -0.14);
    rightArm.add(bow);

    const legGeo = new THREE.BoxGeometry(0.13, 0.72, 0.13);
    legGeo.translate(0, -0.36, 0);
    const leftLeg = new THREE.Mesh(legGeo, bone);
    leftLeg.position.set(-0.12, 0.72, 0);
    const rightLeg = new THREE.Mesh(legGeo, bone);
    rightLeg.position.set(0.12, 0.72, 0);

    group.add(body, head, leftArm, rightArm, leftLeg, rightLeg);
    return { group, head, body, leftArm, rightArm, leftLeg, rightLeg, flashMaterials };
  }

  if (type === 'creeper') {
    const green = new THREE.MeshLambertMaterial({ color: 0x3ea63e });
    flashMaterials.push(green);

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.88, 0.28), green);
    body.position.set(0, 0.84, 0);
    body.castShadow = true;

    const head = new THREE.Group();
    head.position.set(0, 1.52, 0);
    head.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), green));
    addFaceEyes(head, 0x101c10, 0.11, -0.26, 0.06, 0.11);
    const mouth = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.14, 0.02),
      new THREE.MeshBasicMaterial({ color: 0x101c10 }),
    );
    mouth.position.set(0, -0.09, -0.26);
    head.add(mouth);

    const legGeo = new THREE.BoxGeometry(0.22, 0.42, 0.22);
    legGeo.translate(0, -0.21, 0);
    const leftLeg = new THREE.Mesh(legGeo, green);
    leftLeg.position.set(-0.13, 0.42, -0.18);
    const rightLeg = new THREE.Mesh(legGeo, green);
    rightLeg.position.set(0.13, 0.42, -0.18);
    const backLeftLeg = new THREE.Mesh(legGeo, green);
    backLeftLeg.position.set(-0.13, 0.42, 0.18);
    const backRightLeg = new THREE.Mesh(legGeo, green);
    backRightLeg.position.set(0.13, 0.42, 0.18);

    group.add(body, head, leftLeg, rightLeg, backLeftLeg, backRightLeg);
    return {
      group,
      head,
      body,
      leftLeg,
      rightLeg,
      backLeftLeg,
      backRightLeg,
      flashMaterials,
    };
  }

  if (type === 'villager') {
    const style = opts?.biomeStyle ?? 'plains';
    const prof = opts?.profession ?? 'merchant';
    const robePalette: Record<VillageStyle, number> = {
      plains: 0x6b4b32,
      forest: 0x3b6e3c,
      meadow: 0x8f4d6e,
      desert: 0xd9b86c,
      arctic: 0x3d6896,
      antarctic: 0xe3762b,
      mountain: 0x5c6670,
    };
    const trimPalette: Record<VillagerProfession, number> = {
      farmer: 0xd6b145,
      merchant: 0x29c968,
      blacksmith: 0x2d3138,
      librarian: 0x9b3636,
      researcher: 0xf4f7fa,
    };

    const skinMat = new THREE.MeshLambertMaterial({ color: 0xdfb18a });
    const robeMat = new THREE.MeshLambertMaterial({ color: robePalette[style] });
    const accentMat = new THREE.MeshLambertMaterial({ color: trimPalette[prof] });
    flashMaterials.push(skinMat, robeMat, accentMat);

    const body = new THREE.Group();
    body.position.set(0, 1.04, 0);
    const coat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.86, 0.34), robeMat);
    coat.castShadow = true;
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.04), accentMat);
    apron.position.set(0, -0.05, -0.18);
    body.add(coat, apron);

    const head = new THREE.Group();
    head.position.set(0, 1.72, 0);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.54, 0.44), skinMat);
    skull.castShadow = true;
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.19, 0.12), skinMat);
    nose.position.set(0, -0.08, -0.26);
    head.add(skull, nose);
    addFaceEyes(head, 0x2d6938, 0.07, -0.23, 0.04, 0.1);

    // Biome / profession headwear
    if (prof === 'farmer' || style === 'desert') {
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.68), accentMat);
      brim.position.set(0, 0.24, 0);
      head.add(brim);
    } else if (style === 'arctic' || style === 'antarctic' || prof === 'researcher') {
      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.5), robeMat);
      hood.position.set(0, 0.22, 0);
      head.add(hood);
    }

    const arms = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.26, 0.22), robeMat);
    arms.position.set(0, 1.18, -0.12);

    const legGeo = new THREE.BoxGeometry(0.2, 0.62, 0.22);
    legGeo.translate(0, -0.31, 0);
    const leftLeg = new THREE.Mesh(legGeo, robeMat);
    leftLeg.position.set(-0.13, 0.62, 0);
    const rightLeg = new THREE.Mesh(legGeo, robeMat);
    rightLeg.position.set(0.13, 0.62, 0);

    group.add(body, head, arms, leftLeg, rightLeg);
    return { group, head, body, leftLeg, rightLeg, flashMaterials };
  }

  if (type === 'polar_bear') {
    const furMat = new THREE.MeshLambertMaterial({ color: 0xf4f7fb });
    const noseMat = new THREE.MeshLambertMaterial({ color: 0x2b2f36 });
    flashMaterials.push(furMat);

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.82, 1.45), furMat);
    body.position.set(0, 0.86, 0);
    body.castShadow = true;

    const head = new THREE.Group();
    head.position.set(0, 1.02, -0.84);
    head.add(new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.56, 0.56), furMat));
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.26), furMat);
    snout.position.set(0, -0.1, -0.36);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.05), noseMat);
    tip.position.set(0, -0.04, -0.5);
    const earL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.08), furMat);
    earL.position.set(-0.22, 0.3, 0.1);
    const earR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.08), furMat);
    earR.position.set(0.22, 0.3, 0.1);
    head.add(snout, tip, earL, earR);
    addFaceEyes(head, 0x16191f, 0.075, -0.29, 0.06, 0.16);

    const legGeo = new THREE.BoxGeometry(0.26, 0.52, 0.26);
    legGeo.translate(0, -0.26, 0);
    const leftLeg = new THREE.Mesh(legGeo, furMat);
    leftLeg.position.set(-0.28, 0.52, -0.45);
    const rightLeg = new THREE.Mesh(legGeo, furMat);
    rightLeg.position.set(0.28, 0.52, -0.45);
    const backLeftLeg = new THREE.Mesh(legGeo, furMat);
    backLeftLeg.position.set(-0.28, 0.52, 0.45);
    const backRightLeg = new THREE.Mesh(legGeo, furMat);
    backRightLeg.position.set(0.28, 0.52, 0.45);

    group.add(body, head, leftLeg, rightLeg, backLeftLeg, backRightLeg);
    return { group, head, body, leftLeg, rightLeg, backLeftLeg, backRightLeg, flashMaterials };
  }

  if (type === 'penguin') {
    const blackMat = new THREE.MeshLambertMaterial({ color: 0x1f242b });
    const whiteMat = new THREE.MeshLambertMaterial({ color: 0xf7f9fc });
    const beakMat = new THREE.MeshLambertMaterial({ color: 0xf59e24 });
    flashMaterials.push(blackMat, whiteMat);

    const body = new THREE.Group();
    body.position.set(0, 0.52, 0);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.64, 0.36), blackMat);
    back.castShadow = true;
    const belly = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.54, 0.06), whiteMat);
    belly.position.set(0, -0.02, -0.18);
    body.add(back, belly);

    const head = new THREE.Group();
    head.position.set(0, 0.98, 0);
    head.add(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.32, 0.34), blackMat));
    const beak = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.14), beakMat);
    beak.position.set(0, -0.03, -0.22);
    head.add(beak);
    addFaceEyes(head, 0xffffff, 0.06, -0.18, 0.05, 0.1);

    const flipGeo = new THREE.BoxGeometry(0.08, 0.42, 0.16);
    flipGeo.translate(0, -0.18, 0);
    const leftArm = new THREE.Mesh(flipGeo, blackMat);
    leftArm.position.set(-0.24, 0.72, 0);
    const rightArm = new THREE.Mesh(flipGeo, blackMat);
    rightArm.position.set(0.24, 0.72, 0);

    const footGeo = new THREE.BoxGeometry(0.14, 0.16, 0.22);
    footGeo.translate(0, -0.08, -0.03);
    const leftLeg = new THREE.Mesh(footGeo, beakMat);
    leftLeg.position.set(-0.11, 0.16, 0);
    const rightLeg = new THREE.Mesh(footGeo, beakMat);
    rightLeg.position.set(0.11, 0.16, 0);

    group.add(body, head, leftArm, rightArm, leftLeg, rightLeg);
    return { group, head, body, leftArm, rightArm, leftLeg, rightLeg, flashMaterials };
  }

  // Golems (iron_golem, snow_golem, desert_golem, ice_golem, mountain_golem)
  if (type === 'snow_golem') {
    const snowMat = new THREE.MeshLambertMaterial({ color: 0xf4f9ff });
    const headMat = new THREE.MeshLambertMaterial({ color: 0xe68824 });
    const stickMat = new THREE.MeshLambertMaterial({ color: 0x6b4728 });
    flashMaterials.push(snowMat, headMat);

    const body = new THREE.Group();
    body.position.set(0, 0.9, 0);
    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.6, 0.7), snowMat);
    lower.position.y = -0.35;
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.56), snowMat);
    upper.position.y = 0.24;
    body.add(lower, upper);

    const head = new THREE.Group();
    head.position.set(0, 1.65, 0);
    head.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), headMat));
    addFaceEyes(head, 0x1c140d, 0.09, -0.26, 0.04, 0.12);

    const armGeo = new THREE.BoxGeometry(0.1, 0.65, 0.1);
    armGeo.translate(0, -0.25, 0);
    const leftArm = new THREE.Mesh(armGeo, stickMat);
    leftArm.position.set(-0.36, 1.3, 0);
    leftArm.rotation.z = 0.45;
    const rightArm = new THREE.Mesh(armGeo, stickMat);
    rightArm.position.set(0.36, 1.3, 0);
    rightArm.rotation.z = -0.45;

    const legDummyGeo = new THREE.BoxGeometry(0.24, 0.3, 0.24);
    const leftLeg = new THREE.Mesh(legDummyGeo, snowMat);
    leftLeg.position.set(-0.16, 0.15, 0);
    const rightLeg = new THREE.Mesh(legDummyGeo, snowMat);
    rightLeg.position.set(0.16, 0.15, 0);

    group.add(body, head, leftArm, rightArm, leftLeg, rightLeg);
    return { group, head, body, leftArm, rightArm, leftLeg, rightLeg, flashMaterials };
  }

  if (
    type === 'iron_golem' ||
    type === 'desert_golem' ||
    type === 'ice_golem' ||
    type === 'mountain_golem'
  ) {
    const primaryColor =
      type === 'desert_golem'
        ? 0xdcc27e
        : type === 'ice_golem'
          ? 0x79c6f7
          : type === 'mountain_golem'
            ? 0x6e757d
            : 0xd1d6dd;
    const accentColor =
      type === 'desert_golem'
        ? 0xf0ad29
        : type === 'ice_golem'
          ? 0xc4ecff
          : type === 'mountain_golem'
            ? 0x26d468
            : 0x4b8740;
    const eyeColor =
      type === 'desert_golem'
        ? 0xff9f1c
        : type === 'ice_golem'
          ? 0x0ea5e9
          : type === 'mountain_golem'
            ? 0x22c55e
            : 0xc93b32;

    const bodyMat = new THREE.MeshLambertMaterial({ color: primaryColor });
    const coreMat = new THREE.MeshLambertMaterial({ color: accentColor });
    flashMaterials.push(bodyMat, coreMat);

    const body = new THREE.Group();
    body.position.set(0, 1.5, 0);
    const chest = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.92, 0.62), bodyMat);
    chest.castShadow = true;
    const waist = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.34, 0.44), coreMat);
    waist.position.y = -0.58;
    const emblem = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.08), coreMat);
    emblem.position.set(0, 0.08, -0.32);
    body.add(chest, waist, emblem);

    const head = new THREE.Group();
    head.position.set(0, 2.28, -0.06);
    head.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.56, 0.48), bodyMat));
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.2, 0.1), bodyMat);
    nose.position.set(0, -0.1, -0.26);
    head.add(nose);
    addFaceEyes(head, eyeColor, 0.09, -0.25, 0.05, 0.13);

    const armGeo = new THREE.BoxGeometry(0.28, 1.32, 0.3);
    armGeo.translate(0, -0.62, 0);
    const leftArm = new THREE.Mesh(armGeo, bodyMat);
    leftArm.position.set(-0.68, 1.92, 0);
    leftArm.castShadow = true;
    const rightArm = new THREE.Mesh(armGeo, bodyMat);
    rightArm.position.set(0.68, 1.92, 0);
    rightArm.castShadow = true;

    const legGeo = new THREE.BoxGeometry(0.32, 0.88, 0.34);
    legGeo.translate(0, -0.44, 0);
    const leftLeg = new THREE.Mesh(legGeo, bodyMat);
    leftLeg.position.set(-0.24, 0.88, 0);
    const rightLeg = new THREE.Mesh(legGeo, bodyMat);
    rightLeg.position.set(0.24, 0.88, 0);

    group.add(body, head, leftArm, rightArm, leftLeg, rightLeg);
    return { group, head, body, leftArm, rightArm, leftLeg, rightLeg, flashMaterials };
  }

  // Passive pig / sheep
  const isSheep = type === 'sheep';
  const bodyMat = new THREE.MeshLambertMaterial({ color: isSheep ? 0xf2f0e8 : 0xe89ea0 });
  const skinMat = new THREE.MeshLambertMaterial({ color: isSheep ? 0xc7a896 : 0xe08d91 });
  flashMaterials.push(bodyMat, skinMat);

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(isSheep ? 0.68 : 0.6, isSheep ? 0.62 : 0.48, 0.92),
    bodyMat,
  );
  body.position.set(0, 0.68, 0);
  body.castShadow = true;

  const head = new THREE.Group();
  head.position.set(0, 0.86, -0.56);
  head.add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.4, 0.42), skinMat));
  addFaceEyes(head, 0x221c18, 0.065, -0.22, 0.04, 0.11);
  if (!isSheep) {
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.1), bodyMat);
    snout.position.set(0, -0.06, -0.24);
    head.add(snout);
  }

  const legGeo = new THREE.BoxGeometry(0.16, 0.42, 0.16);
  legGeo.translate(0, -0.21, 0);
  const leftLeg = new THREE.Mesh(legGeo, skinMat);
  leftLeg.position.set(-0.18, 0.42, -0.28);
  const rightLeg = new THREE.Mesh(legGeo, skinMat);
  rightLeg.position.set(0.18, 0.42, -0.28);
  const backLeftLeg = new THREE.Mesh(legGeo, skinMat);
  backLeftLeg.position.set(-0.18, 0.42, 0.28);
  const backRightLeg = new THREE.Mesh(legGeo, skinMat);
  backRightLeg.position.set(0.18, 0.42, 0.28);

  group.add(body, head, leftLeg, rightLeg, backLeftLeg, backRightLeg);
  return {
    group,
    head,
    body,
    leftLeg,
    rightLeg,
    backLeftLeg,
    backRightLeg,
    flashMaterials,
  };
}

export function createDropMesh(itemId: ItemId): THREE.Group {
  const def = getItemDef(itemId);
  const group = new THREE.Group();
  const color = def?.color ?? '#cccccc';
  const mat = new THREE.MeshLambertMaterial({ color });
  const cube = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), mat);
  cube.position.y = 0.28;
  group.add(cube);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.2, 10),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);
  return group;
}

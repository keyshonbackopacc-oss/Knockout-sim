import * as THREE from 'three';
import { FighterProfile, PunchType } from '../shared/fighters';
import { ProceduralTextureSet } from './textures';

export interface FighterRig {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  gloveLeftMesh: THREE.Mesh;
  gloveRightMesh: THREE.Mesh;
  skinMat: THREE.MeshPhysicalMaterial;
  contactShadow: THREE.Mesh;
  specialAura: THREE.Mesh;
  dispose: () => void;
}

export interface FirstPersonGlovesRig {
  root: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftGlove: THREE.Group;
  rightGlove: THREE.Group;
  dispose: () => void;
}

function makeGloveGroup(
  gloveColor: number,
  trimColor: number,
  wrapColor: number,
  textures: ProceduralTextureSet,
  isLeft: boolean,
): { group: THREE.Group; mainMesh: THREE.Mesh } {
  const g = new THREE.Group();
  const leatherMat = new THREE.MeshPhysicalMaterial({
    color: gloveColor,
    roughness: 0.42,
    roughnessMap: textures.gloveLeatherRough,
    metalness: 0.1,
    clearcoat: 0.48,
    clearcoatRoughness: 0.34,
    bumpMap: textures.gloveLeatherBump,
    bumpScale: 0.011,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: trimColor,
    roughness: 0.32,
    metalness: 0.42,
  });
  const wrapMat = new THREE.MeshStandardMaterial({
    color: wrapColor,
    roughness: 0.92,
    metalness: 0.0,
  });

  // Main padded fist contour
  const mainGeo = new THREE.SphereGeometry(0.09, 24, 18);
  mainGeo.scale(0.96, 0.88, 1.2);
  const mainMesh = new THREE.Mesh(mainGeo, leatherMat);
  mainMesh.castShadow = true;
  g.add(mainMesh);

  // Sculpted knuckle striking surface
  const knuckleGeo = new THREE.CylinderGeometry(0.058, 0.062, 0.13, 18);
  knuckleGeo.rotateZ(Math.PI / 2);
  const knuckle = new THREE.Mesh(knuckleGeo, leatherMat);
  knuckle.position.set(0, 0.016, 0.07);
  knuckle.scale.set(1, 0.84, 0.68);
  knuckle.castShadow = true;
  g.add(knuckle);

  // Attached padded thumb
  const thumbGeo = new THREE.CapsuleGeometry(0.029, 0.068, 8, 12);
  const thumb = new THREE.Mesh(thumbGeo, leatherMat);
  thumb.position.set(isLeft ? 0.076 : -0.076, -0.016, 0.022);
  thumb.rotation.set(0.76, 0, isLeft ? -0.46 : 0.46);
  g.add(thumb);

  // Glove wrist cuff & embossed piping
  const cuffGeo = new THREE.CylinderGeometry(0.066, 0.057, 0.12, 18);
  cuffGeo.rotateX(Math.PI / 2);
  const cuff = new THREE.Mesh(cuffGeo, leatherMat);
  cuff.position.set(0, -0.005, -0.108);
  g.add(cuff);

  const strapGeo = new THREE.CylinderGeometry(0.068, 0.066, 0.028, 18);
  strapGeo.rotateX(Math.PI / 2);
  const strap = new THREE.Mesh(strapGeo, trimMat);
  strap.position.set(0, -0.005, -0.134);
  g.add(strap);

  // Gold-rimmed wrist patch
  const patch = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.022, 0.044), trimMat);
  patch.position.set(0, 0.06, -0.104);
  g.add(patch);

  // Athletic white hand-wrap laces underneath cuff
  for (let i = 0; i < 3; i++) {
    const lace = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.012, 0.014), wrapMat);
    lace.position.set(0, -0.058, -0.08 - i * 0.026);
    g.add(lace);
  }

  return { group: g, mainMesh };
}

export function createOpponentFighterRig(
  profile: FighterProfile,
  textures: ProceduralTextureSet,
): FighterRig {
  const a = profile.appearance;
  const root = new THREE.Group();
  root.scale.set(a.widthScale, a.heightScale, a.widthScale);

  // Lifelike sweaty athletic skin PBR material
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: a.skinHex,
    roughness: 0.42,
    metalness: 0.02,
    clearcoat: 0.34,
    clearcoatRoughness: 0.3,
    bumpMap: textures.skinBump,
    bumpScale: 0.005,
  });

  const torsoSkinMat = new THREE.MeshPhysicalMaterial({
    color: a.skinHex,
    map: textures.torsoDetailMap,
    roughness: 0.4,
    metalness: 0.02,
    clearcoat: 0.38,
    clearcoatRoughness: 0.28,
    bumpMap: textures.skinBump,
    bumpScale: 0.005,
  });

  const trunksMat = new THREE.MeshPhysicalMaterial({
    color: a.trunksHex,
    roughness: 0.3,
    metalness: 0.22,
    sheen: 0.85,
    sheenRoughness: 0.3,
    sheenColor: new THREE.Color(a.trunksAccentHex),
    bumpMap: textures.satinBump,
    bumpScale: 0.014,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: a.trunksAccentHex,
    roughness: 0.3,
    metalness: 0.48,
  });

  const waistbandMat = new THREE.MeshStandardMaterial({
    color: a.waistbandHex,
    roughness: 0.5,
    metalness: 0.16,
  });

  const hairMat = new THREE.MeshStandardMaterial({
    color: a.hairHex,
    roughness: 0.86,
    metalness: 0.04,
  });

  const bootMat = new THREE.MeshPhysicalMaterial({
    color: a.bootHex,
    roughness: 0.38,
    metalness: 0.14,
    clearcoat: 0.2,
  });

  const soleMat = new THREE.MeshStandardMaterial({
    color: 0xe2e0da,
    roughness: 0.88,
    metalness: 0.0,
  });

  // Contact shadow grounding decal
  const shadowGeo = new THREE.PlaneGeometry(1.55, 1.55);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    depthWrite: false,
    opacity: 0.62,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.015;
  root.add(contactShadow);

  // Special ability aura ring at feet
  const auraGeo = new THREE.RingGeometry(0.46, 0.62, 40);
  auraGeo.rotateX(-Math.PI / 2);
  const auraMat = new THREE.MeshBasicMaterial({
    color: profile.special.accentHex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const specialAura = new THREE.Mesh(auraGeo, auraMat);
  specialAura.position.y = 0.025;
  root.add(specialAura);

  // Hips pivot
  const hips = new THREE.Group();
  hips.position.y = 0.94;
  root.add(hips);

  // Wide embroidered waistband
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.188, 0.194, 0.105, 22), waistbandMat);
  belt.scale.set(1.06, 1, 0.78);
  belt.position.y = 0.05;
  belt.castShadow = true;
  hips.add(belt);

  const beltTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.016, 22), trimMat);
  beltTrim.scale.set(1.06, 1, 0.79);
  beltTrim.position.y = 0.098;
  hips.add(beltTrim);

  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.198, 0.218, 0.22, 22), trunksMat);
  pelvis.scale.set(1.06, 1, 0.82);
  pelvis.position.y = -0.09;
  pelvis.castShadow = true;
  hips.add(pelvis);

  // Articulated legs + lace-up high-top boxing boots
  const buildLeg = (side: -1 | 1): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.125, -0.06, side === -1 ? 0.08 : -0.1);

    const shortLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.128, 0.27, 18), trunksMat);
    shortLeg.position.y = -0.13;
    shortLeg.castShadow = true;
    legPivot.add(shortLeg);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.28, 0.072), trimMat);
    stripe.position.set(side * 0.116, -0.12, 0);
    legPivot.add(stripe);

    const hemTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.022, 18), trimMat);
    hemTrim.position.y = -0.258;
    legPivot.add(hemTrim);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.084, 0.16, 8, 14), skinMat);
    thigh.position.y = -0.34;
    thigh.castShadow = true;
    legPivot.add(thigh);

    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), skinMat);
    knee.position.set(0, -0.45, 0.015);
    legPivot.add(knee);

    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.066, 0.22, 8, 14), skinMat);
    calf.position.set(0, -0.58, -0.015);
    calf.castShadow = true;
    legPivot.add(calf);

    const bootShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.063, 0.056, 0.23, 14), bootMat);
    bootShaft.position.set(0, -0.71, -0.008);
    bootShaft.castShadow = true;
    legPivot.add(bootShaft);

    const bootCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.064, 0.024, 14), trimMat);
    bootCollar.position.set(0, -0.605, -0.008);
    legPivot.add(bootCollar);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.106, 0.078, 0.245), bootMat);
    foot.position.set(0, -0.825, 0.052);
    foot.castShadow = true;
    legPivot.add(foot);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.022, 0.254), soleMat);
    sole.position.set(0, -0.87, 0.052);
    legPivot.add(sole);

    return legPivot;
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  hips.add(leftLeg, rightLeg);

  // Upper Torso
  const torso = new THREE.Group();
  torso.position.y = 0.09;
  hips.add(torso);

  // Tapered waist / abs with anatomical multiply map
  const abs = new THREE.Mesh(new THREE.CylinderGeometry(0.184, 0.16, 0.25, 22), torsoSkinMat);
  abs.scale.set(1.06, 1, 0.72);
  abs.position.y = 0.12;
  abs.castShadow = true;
  torso.add(abs);

  // Broad upper chest / lats
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.246, 0.188, 0.32, 24), torsoSkinMat);
  chest.scale.set(1.12, 1, 0.75);
  chest.position.y = 0.355;
  chest.castShadow = true;
  torso.add(chest);

  // Sculpted pectorals & clavicle highlights
  const pecGeo = new THREE.SphereGeometry(0.11, 18, 12);
  pecGeo.scale(1.18, 0.76, 0.66);
  const leftPec = new THREE.Mesh(pecGeo, skinMat);
  leftPec.position.set(-0.096, 0.39, 0.12);
  const rightPec = new THREE.Mesh(pecGeo, skinMat);
  rightPec.position.set(0.096, 0.39, 0.12);
  torso.add(leftPec, rightPec);

  // Clavicles
  const clavGeo = new THREE.CapsuleGeometry(0.016, 0.12, 4, 8);
  clavGeo.rotateZ(Math.PI / 2);
  const lClav = new THREE.Mesh(clavGeo, skinMat);
  lClav.position.set(-0.095, 0.478, 0.098);
  lClav.rotation.z = 0.12;
  const rClav = new THREE.Mesh(clavGeo, skinMat);
  rClav.position.set(0.095, 0.478, 0.098);
  rClav.rotation.z = -0.12;
  torso.add(lClav, rClav);

  // Broad trapezius muscles
  const traps = new THREE.Mesh(new THREE.CylinderGeometry(0.124, 0.22, 0.098, 18), skinMat);
  traps.scale.set(1.22, 1, 0.76);
  traps.position.y = 0.52;
  torso.add(traps);

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.086, 0.135, 16), skinMat);
  neck.position.y = 0.57;
  neck.castShadow = true;
  torso.add(neck);

  // Head sculpt
  const head = new THREE.Group();
  head.position.set(0, 0.692, 0.016);
  torso.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.124, 24, 20), skinMat);
  skull.scale.set(0.92, 1.08, 1.0);
  skull.castShadow = true;
  head.add(skull);

  // Sculpted jawline & chin
  const jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.06, 0.096, 16), skinMat);
  jaw.scale.set(0.96, 1, 0.96);
  jaw.position.set(0, -0.068, 0.025);
  head.add(jaw);

  // Subtle cheekbone definition
  [-0.072, 0.072].forEach((cx) => {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), skinMat);
    cheek.position.set(cx, -0.015, 0.082);
    cheek.scale.set(1.1, 0.82, 0.8);
    head.add(cheek);
  });

  // Brow ridge & dark focused eyebrows
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.025, 0.052), skinMat);
  brow.position.set(0, 0.034, 0.098);
  head.add(brow);
  [-0.044, 0.044].forEach((bx, idx) => {
    const eb = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.011, 0.015), hairMat);
    eb.position.set(bx, 0.036, 0.118);
    eb.rotation.z = idx === 0 ? -0.14 : 0.14;
    head.add(eb);
  });

  // Nose bridge + nostrils tip
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.019, 0.058, 8), skinMat);
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, -0.008, 0.123);
  head.add(nose);
  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), skinMat);
  noseTip.position.set(0, -0.025, 0.128);
  head.add(noseTip);

  // Ears
  const earGeo = new THREE.SphereGeometry(0.027, 10, 8);
  earGeo.scale(0.42, 1.12, 0.72);
  const leftEar = new THREE.Mesh(earGeo, skinMat);
  leftEar.position.set(-0.115, 0.0, -0.01);
  const rightEar = new THREE.Mesh(earGeo, skinMat);
  rightEar.position.set(0.115, 0.0, -0.01);
  head.add(leftEar, rightEar);

  // Eyes with sclera & dark iris
  const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xebe8e2 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0e1014 });
  [-0.04, 0.04].forEach((ex) => {
    const ew = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 10), eyeWhiteMat);
    ew.position.set(ex, 0.017, 0.108);
    ew.scale.set(1.12, 0.68, 0.55);
    const pu = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 10, 10), pupilMat);
    pu.position.set(ex, 0.017, 0.115);
    head.add(ew, pu);
  });

  // Mouthguard & lips
  const lipMat = new THREE.MeshStandardMaterial({ color: a.skinShadowHex, roughness: 0.55 });
  const lip = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.018, 0.02), lipMat);
  lip.position.set(0, -0.064, 0.101);
  head.add(lip);

  const mouthMat = new THREE.MeshStandardMaterial({ color: a.trunksAccentHex, roughness: 0.35 });
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.009, 0.022), mouthMat);
  mouth.position.set(0, -0.063, 0.104);
  head.add(mouth);

  // Fighter-specific hair + optional beard shadow
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.125, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat,
  );
  hairCap.scale.set(0.94, 1.08, 1.01);
  hairCap.position.set(0, 0.018, -0.008);
  head.add(hairCap);

  if (a.hairStyle === 'slick') {
    const slickBack = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.042, 0.165), hairMat);
    slickBack.position.set(0, 0.105, -0.018);
    slickBack.rotation.x = -0.18;
    head.add(slickBack);
    // Champion beard matching Lorenzo Vance portrait
    const beard = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.058, 0.06, 12), hairMat);
    beard.scale.set(0.98, 1, 0.85);
    beard.position.set(0, -0.088, 0.044);
    head.add(beard);
  } else if (a.hairStyle === 'braids') {
    for (let i = -2; i <= 2; i++) {
      const braid = new THREE.Mesh(new THREE.CapsuleGeometry(0.0125, 0.155, 4, 8), hairMat);
      braid.position.set(i * 0.032, 0.11, -0.024);
      braid.rotation.x = Math.PI * 0.48;
      head.add(braid);
    }
  } else if (a.hairStyle === 'fade') {
    const topFade = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.106, 0.026, 16), hairMat);
    topFade.position.set(0, 0.123, -0.005);
    head.add(topFade);
  }

  // Arms + sculpted biceps/forearms + hand wraps + laced leather gloves
  const buildArm = (side: -1 | 1): { shoulder: THREE.Group; elbow: THREE.Group; gloveMesh: THREE.Mesh } => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.285, 0.44, 0.0);

    const delt = new THREE.Mesh(new THREE.SphereGeometry(0.092, 18, 14), skinMat);
    delt.scale.set(1.02, 1.06, 0.96);
    delt.castShadow = true;
    shoulder.add(delt);

    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.063, 0.21, 8, 14), skinMat);
    upper.position.set(0, -0.15, 0);
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.28, 0);
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.195, 8, 14), skinMat);
    forearm.position.set(0, 0, 0.13);
    forearm.rotation.x = Math.PI / 2;
    forearm.castShadow = true;
    elbow.add(forearm);

    const wristWrap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.048, 0.062, 14),
      new THREE.MeshStandardMaterial({ color: 0xebe8e2, roughness: 0.92 }),
    );
    wristWrap.rotation.x = Math.PI / 2;
    wristWrap.position.set(0, 0, 0.225);
    elbow.add(wristWrap);

    const { group: gloveGroup, mainMesh } = makeGloveGroup(
      a.gloveHex,
      a.gloveTrimHex,
      0xebe8e2,
      textures,
      side === -1,
    );
    gloveGroup.position.set(0, 0.005, 0.34);
    elbow.add(gloveGroup);

    return { shoulder, elbow, gloveMesh: mainMesh };
  };

  const leftArmBuilt = buildArm(-1);
  const rightArmBuilt = buildArm(1);
  torso.add(leftArmBuilt.shoulder, rightArmBuilt.shoulder);

  return {
    root,
    hips,
    torso,
    head,
    leftShoulder: leftArmBuilt.shoulder,
    leftElbow: leftArmBuilt.elbow,
    rightShoulder: rightArmBuilt.shoulder,
    rightElbow: rightArmBuilt.elbow,
    leftLeg,
    rightLeg,
    gloveLeftMesh: leftArmBuilt.gloveMesh,
    gloveRightMesh: rightArmBuilt.gloveMesh,
    skinMat,
    contactShadow,
    specialAura,
    dispose: () => {
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    },
  };
}

export function createFirstPersonGloves(
  profile: FighterProfile,
  textures: ProceduralTextureSet,
): FirstPersonGlovesRig {
  const a = profile.appearance;
  const root = new THREE.Group();

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: a.skinHex,
    roughness: 0.4,
    clearcoat: 0.35,
    clearcoatRoughness: 0.28,
    bumpMap: textures.skinBump,
    bumpScale: 0.004,
  });

  const wrapMat = new THREE.MeshStandardMaterial({ color: 0xeae7e0, roughness: 0.92 });

  const makeArm = (side: -1 | 1): { arm: THREE.Group; glove: THREE.Group } => {
    const arm = new THREE.Group();
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.34, 8, 16), skinMat);
    forearm.rotation.x = Math.PI / 2;
    forearm.position.set(0, -0.02, 0.21);
    arm.add(forearm);

    // Athletic wrist tape ring
    const tape = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.057, 0.075, 16), wrapMat);
    tape.rotation.x = Math.PI / 2;
    tape.position.set(0, -0.014, 0.11);
    arm.add(tape);

    const { group: glove } = makeGloveGroup(a.gloveHex, a.gloveTrimHex, 0xeae7e0, textures, side === -1);
    glove.scale.setScalar(1.24);
    glove.position.set(0, 0.01, -0.02);
    glove.rotation.set(-0.28, side * -0.18, side * -0.2);
    arm.add(glove);

    return { arm, glove };
  };

  const l = makeArm(-1);
  const r = makeArm(1);
  l.arm.position.set(-0.28, -0.24, -0.52);
  r.arm.position.set(0.28, -0.23, -0.48);

  root.add(l.arm, r.arm);

  return {
    root,
    leftArm: l.arm,
    rightArm: r.arm,
    leftGlove: l.glove,
    rightGlove: r.glove,
    dispose: () => {
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    },
  };
}

export function applyPunchPose(
  rig: FighterRig,
  punch: PunchType | null,
  progress: number,
): void {
  if (!punch) return;
  const ext = Math.sin(Math.min(1, progress) * Math.PI);
  if (punch === 'jab') {
    rig.leftShoulder.rotation.set(-0.35 - ext * 0.95, ext * 0.14, 0.2);
    rig.leftElbow.rotation.set(-1.35 + ext * 1.25, 0, 0);
    rig.torso.rotation.y = -ext * 0.28;
  } else if (punch === 'cross') {
    rig.rightShoulder.rotation.set(-0.35 - ext * 1.05, -ext * 0.18, -0.2);
    rig.rightElbow.rotation.set(-1.35 + ext * 1.28, 0, 0);
    rig.torso.rotation.y = ext * 0.42;
  } else if (punch === 'left_hook') {
    rig.leftShoulder.rotation.set(-1.18, -0.6 + ext * 1.15, 0.45);
    rig.leftElbow.rotation.set(-1.1, 0.55, 0);
    rig.torso.rotation.y = -ext * 0.55;
  } else if (punch === 'right_hook') {
    rig.rightShoulder.rotation.set(-1.18, 0.6 - ext * 1.15, -0.45);
    rig.rightElbow.rotation.set(-1.1, -0.55, 0);
    rig.torso.rotation.y = ext * 0.55;
  } else if (punch === 'uppercut') {
    rig.rightShoulder.rotation.set(-0.1 - ext * 1.55, 0, -0.15);
    rig.rightElbow.rotation.set(-1.4 + ext * 0.5, 0, 0);
    rig.torso.rotation.y = ext * 0.35;
    rig.torso.rotation.x = -ext * 0.18;
  }
}

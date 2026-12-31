import * as THREE from 'three';
import { FighterProfile, PunchType } from '../shared/fighters';
import { ProceduralTextureSet } from './textures';

export interface FighterFaceRig {
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  upperLidL: THREE.Mesh;
  upperLidR: THREE.Mesh;
  jawGroup: THREE.Group;
  mouthGuard: THREE.Mesh;
  faceSkinMat: THREE.MeshPhysicalMaterial;
  baseSkinColor: THREE.Color;
  flushColor: THREE.Color;
}

export interface FighterRig {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  face: FighterFaceRig;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  gloveLeftMesh: THREE.Mesh;
  gloveRightMesh: THREE.Mesh;
  skinMat: THREE.MeshPhysicalMaterial;
  torsoSkinMat: THREE.MeshPhysicalMaterial;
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
  skinMat: THREE.MeshPhysicalMaterial;
  dispose: () => void;
}

// Anatomical LatheGeometry helper (smooth silhouette, zero boxy joints)
function makeLathe(
  radii: Array<[number, number]>,
  segments = 20,
  scaleX = 1,
  scaleZ = 1,
): THREE.BufferGeometry {
  const pts = radii.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, segments);
  if (scaleX !== 1 || scaleZ !== 1) {
    geo.scale(scaleX, 1, scaleZ);
  }
  geo.computeVertexNormals();
  return geo;
}

function makeGloveGroup(
  gloveColor: number,
  trimColor: number,
  wrapColor: number,
  textures: ProceduralTextureSet,
  isLeft: boolean,
): { group: THREE.Group; mainMesh: THREE.Mesh } {
  const g = new THREE.Group();

  // Authentic pebbled & double-stitched cowhide leather PBR material
  const leatherMat = new THREE.MeshPhysicalMaterial({
    color: gloveColor,
    map: textures.gloveLeatherMap,
    normalMap: textures.gloveLeatherNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.72,
    roughnessMap: textures.gloveLeatherRough,
    metalness: 0.08,
    clearcoat: 0.56,
    clearcoatRoughness: 0.28,
    envMapIntensity: 1.25,
  });

  const pipingMat = new THREE.MeshPhysicalMaterial({
    color: trimColor,
    roughness: 0.34,
    metalness: 0.48,
    clearcoat: 0.4,
  });

  const goldPatchMat = new THREE.MeshPhysicalMaterial({
    color: trimColor,
    roughness: 0.26,
    metalness: 0.72,
    clearcoat: 0.55,
  });

  const wrapMat = new THREE.MeshStandardMaterial({
    color: wrapColor,
    map: textures.wrapMap,
    normalMap: textures.wrapNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.92,
    metalness: 0.0,
  });

  // Sculpted padded fist body (curved natural boxing glove profile via Lathe)
  const fistGeo = makeLathe(
    [
      [0.048, -0.092],
      [0.068, -0.068],
      [0.082, -0.032],
      [0.092, 0.012],
      [0.091, 0.052],
      [0.078, 0.086],
      [0.048, 0.106],
      [0.008, 0.112],
    ],
    22,
    0.94,
    0.86,
  );
  fistGeo.rotateX(Math.PI / 2);
  const mainMesh = new THREE.Mesh(fistGeo, leatherMat);
  mainMesh.castShadow = true;
  mainMesh.receiveShadow = true;
  g.add(mainMesh);

  // Curved high-density knuckle impact padding ridge
  const knuckleGeo = new THREE.CylinderGeometry(0.052, 0.058, 0.128, 18);
  knuckleGeo.rotateZ(Math.PI / 2);
  const knuckle = new THREE.Mesh(knuckleGeo, leatherMat);
  knuckle.position.set(0, 0.018, 0.07);
  knuckle.scale.set(1.0, 0.84, 0.72);
  knuckle.castShadow = true;
  g.add(knuckle);

  // Raised leather piping welt curving across knuckle-to-cuff seam
  const pipeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.076, -0.01, -0.025),
    new THREE.Vector3(-0.078, 0.055, 0.022),
    new THREE.Vector3(0.0, 0.078, 0.038),
    new THREE.Vector3(0.078, 0.055, 0.022),
    new THREE.Vector3(0.076, -0.01, -0.025),
  ]);
  const pipeMesh = new THREE.Mesh(new THREE.TubeGeometry(pipeCurve, 20, 0.0055, 6, false), pipingMat);
  g.add(pipeMesh);

  // Anatomically curved attached thumb + leather thumb-lock bridge
  const thumbCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(isLeft ? 0.052 : -0.052, -0.032, -0.048),
    new THREE.Vector3(isLeft ? 0.088 : -0.088, -0.018, -0.004),
    new THREE.Vector3(isLeft ? 0.078 : -0.078, 0.012, 0.052),
  ]);
  const thumb = new THREE.Mesh(new THREE.TubeGeometry(thumbCurve, 12, 0.029, 10, false), leatherMat);
  thumb.castShadow = true;
  g.add(thumb);

  const thumbCap = new THREE.Mesh(new THREE.SphereGeometry(0.029, 10, 8), leatherMat);
  thumbCap.position.set(isLeft ? 0.078 : -0.078, 0.012, 0.052);
  g.add(thumbCap);

  // Thumb-lock safety bridge
  const lockStrap = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.014, 0.024), pipingMat);
  lockStrap.position.set(isLeft ? 0.064 : -0.064, 0.012, 0.044);
  g.add(lockStrap);

  // Sculpted flared leather wrist cuff
  const cuffGeo = makeLathe(
    [
      [0.057, -0.065],
      [0.061, -0.03],
      [0.064, 0.01],
      [0.069, 0.052],
      [0.063, 0.068],
    ],
    20,
    0.98,
    0.92,
  );
  cuffGeo.rotateX(Math.PI / 2);
  const cuff = new THREE.Mesh(cuffGeo, leatherMat);
  cuff.position.set(0, -0.006, -0.118);
  cuff.castShadow = true;
  g.add(cuff);

  // Cuff collar trim rings (top & bottom leather welt)
  [-0.084, -0.168].forEach((cz) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.063, 0.006, 8, 22), pipingMat);
    ring.scale.set(0.99, 0.92, 1);
    ring.position.set(0, -0.006, cz);
    g.add(ring);
  });

  // Embossed championship gold wrist label patch
  const patch = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.016, 0.044), goldPatchMat);
  patch.position.set(0, 0.061, -0.122);
  g.add(patch);

  // Real criss-crossed cotton wrist laces on underside of glove cuff
  const laceMat = new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.88 });
  for (let i = 0; i < 4; i++) {
    const lz = -0.09 - i * 0.024;
    const l1 = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.007, 0.009), laceMat);
    l1.position.set(0, -0.061, lz);
    l1.rotation.y = 0.28;
    const l2 = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.007, 0.009), laceMat);
    l2.position.set(0, -0.061, lz);
    l2.rotation.y = -0.28;
    g.add(l1, l2);
  }

  // Visible white hand-wrap gauze peeking into palm/wrist
  const palmWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.049, 0.045, 14), wrapMat);
  palmWrap.rotation.x = Math.PI / 2;
  palmWrap.position.set(0, -0.018, -0.165);
  g.add(palmWrap);

  return { group: g, mainMesh };
}

export function createOpponentFighterRig(
  profile: FighterProfile,
  textures: ProceduralTextureSet,
): FighterRig {
  const a = profile.appearance;
  const root = new THREE.Group();
  root.scale.set(a.widthScale, a.heightScale, a.widthScale);

  // Realistic human skin PBR (normal-mapped pores + sweat beads + oily specular roughness)
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: a.skinHex,
    map: textures.skinMap,
    normalMap: textures.skinNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.62,
    roughnessMap: textures.skinRough,
    metalness: 0.02,
    clearcoat: 0.34,
    clearcoatRoughness: 0.28,
    sheen: 0.16,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(0xffbfa0),
    envMapIntensity: 1.15,
  });

  const torsoSkinMat = new THREE.MeshPhysicalMaterial({
    color: a.skinHex,
    map: textures.torsoDetailMap,
    normalMap: textures.skinNormal,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.58,
    roughnessMap: textures.skinRough,
    metalness: 0.02,
    clearcoat: 0.4,
    clearcoatRoughness: 0.26,
    sheen: 0.18,
    sheenRoughness: 0.68,
    sheenColor: new THREE.Color(0xffbfa0),
    envMapIntensity: 1.2,
  });

  // Dedicated face material so hit redness/bruising flush dynamically updates independently!
  const baseSkinColor = new THREE.Color(a.skinHex);
  const flushColor = baseSkinColor.clone().lerp(new THREE.Color(0x9a2020), 0.38);
  const faceSkinMat = new THREE.MeshPhysicalMaterial({
    color: baseSkinColor.clone(),
    map: textures.faceDetailMap,
    normalMap: textures.skinNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.56,
    roughnessMap: textures.skinRough,
    metalness: 0.02,
    clearcoat: 0.38,
    clearcoatRoughness: 0.26,
    sheen: 0.2,
    sheenRoughness: 0.66,
    sheenColor: new THREE.Color(0xffbfa0),
    envMapIntensity: 1.18,
  });

  // Authentic satin championship trunks
  const trunksMat = new THREE.MeshPhysicalMaterial({
    color: a.trunksHex,
    normalMap: textures.satinNormal,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.52,
    roughnessMap: textures.satinRough,
    metalness: 0.26,
    sheen: 0.95,
    sheenRoughness: 0.26,
    sheenColor: new THREE.Color(a.trunksAccentHex),
    envMapIntensity: 1.3,
  });

  const trimMat = new THREE.MeshPhysicalMaterial({
    color: a.trunksAccentHex,
    roughness: 0.28,
    metalness: 0.62,
    clearcoat: 0.3,
  });

  const waistbandMat = new THREE.MeshPhysicalMaterial({
    color: a.waistbandHex,
    normalMap: textures.satinNormal,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.48,
    metalness: 0.2,
    sheen: 0.6,
  });

  const hairMat = new THREE.MeshPhysicalMaterial({
    color: a.hairHex,
    roughness: 0.78,
    metalness: 0.05,
    sheen: 0.32,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(0x555250),
  });

  const bootMat = new THREE.MeshPhysicalMaterial({
    color: a.bootHex,
    map: textures.gloveLeatherMap,
    normalMap: textures.gloveLeatherNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.44,
    metalness: 0.14,
    clearcoat: 0.32,
    clearcoatRoughness: 0.3,
  });

  const wrapMat = new THREE.MeshStandardMaterial({
    color: 0xebe8e0,
    map: textures.wrapMap,
    normalMap: textures.wrapNormal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.92,
  });

  const soleMat = new THREE.MeshStandardMaterial({ color: 0xe6e4de, roughness: 0.86 });

  // Soft contact shadow grounding decal
  const shadowGeo = new THREE.PlaneGeometry(1.65, 1.65);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    depthWrite: false,
    opacity: 0.68,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.016;
  root.add(contactShadow);

  // Special ability aura ring at feet
  const auraGeo = new THREE.RingGeometry(0.46, 0.64, 48);
  auraGeo.rotateX(-Math.PI / 2);
  const auraMat = new THREE.MeshBasicMaterial({
    color: profile.special.accentHex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const specialAura = new THREE.Mesh(auraGeo, auraMat);
  specialAura.position.y = 0.024;
  root.add(specialAura);

  // Hips pivot
  const hips = new THREE.Group();
  hips.position.y = 0.94;
  root.add(hips);

  // Wide embroidered waistband + front gold buckle emblem
  const beltGeo = makeLathe(
    [
      [0.194, 0],
      [0.192, 0.055],
      [0.186, 0.11],
    ],
    26,
    1.07,
    0.79,
  );
  const belt = new THREE.Mesh(beltGeo, waistbandMat);
  belt.castShadow = true;
  hips.add(belt);

  const beltTrim = new THREE.Mesh(new THREE.TorusGeometry(0.188, 0.008, 8, 28), trimMat);
  beltTrim.rotation.x = Math.PI / 2;
  beltTrim.scale.set(1.07, 0.79, 1);
  beltTrim.position.y = 0.105;
  hips.add(beltTrim);

  const emblem = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.044, 0.02), trimMat);
  emblem.position.set(0, 0.055, 0.151);
  hips.add(emblem);

  // Sculpted flared satin trunks pelvis
  const pelvisGeo = makeLathe(
    [
      [0.218, -0.21],
      [0.212, -0.1],
      [0.196, 0.005],
    ],
    26,
    1.06,
    0.83,
  );
  const pelvis = new THREE.Mesh(pelvisGeo, trunksMat);
  pelvis.castShadow = true;
  pelvis.receiveShadow = true;
  hips.add(pelvis);

  // Articulated legs (muscular thighs, knees, calves, lace-up high-top leather boots)
  const buildLeg = (side: -1 | 1): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.125, -0.06, side === -1 ? 0.085 : -0.105);

    const shortLegGeo = makeLathe(
      [
        [0.132, -0.265],
        [0.124, -0.13],
        [0.114, 0.01],
      ],
      20,
      1,
      1.04,
    );
    const shortLeg = new THREE.Mesh(shortLegGeo, trunksMat);
    shortLeg.castShadow = true;
    legPivot.add(shortLeg);

    // Side contrast satin stripe & hem piping
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.272, 0.068), trimMat);
    stripe.position.set(side * 0.122, -0.128, 0);
    legPivot.add(stripe);

    const hemTrim = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.009, 8, 22), trimMat);
    hemTrim.rotation.x = Math.PI / 2;
    hemTrim.position.y = -0.264;
    legPivot.add(hemTrim);

    // Sculpted quadriceps thigh
    const thighGeo = makeLathe(
      [
        [0.064, -0.44],
        [0.078, -0.35],
        [0.092, -0.26],
        [0.088, -0.18],
      ],
      18,
      0.98,
      1.06,
    );
    const thigh = new THREE.Mesh(thighGeo, skinMat);
    thigh.castShadow = true;
    thigh.receiveShadow = true;
    legPivot.add(thigh);

    // Anatomical knee cap
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.063, 14, 10), skinMat);
    knee.position.set(0, -0.445, 0.014);
    knee.scale.set(0.96, 1.0, 1.04);
    legPivot.add(knee);

    // Sculpted gastrocnemius calf
    const calfGeo = makeLathe(
      [
        [0.044, -0.68],
        [0.062, -0.6],
        [0.073, -0.53],
        [0.062, -0.46],
      ],
      18,
      0.94,
      1.08,
    );
    const calf = new THREE.Mesh(calfGeo, skinMat);
    calf.position.z = -0.012;
    calf.castShadow = true;
    legPivot.add(calf);

    // Curved leather high-top boxing boot shaft
    const bootShaftGeo = makeLathe(
      [
        [0.055, -0.815],
        [0.058, -0.74],
        [0.065, -0.65],
        [0.068, -0.585],
      ],
      16,
      0.96,
      1.06,
    );
    const bootShaft = new THREE.Mesh(bootShaftGeo, bootMat);
    bootShaft.position.z = -0.008;
    bootShaft.castShadow = true;
    legPivot.add(bootShaft);

    const bootCollar = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.008, 8, 20), trimMat);
    bootCollar.rotation.x = Math.PI / 2;
    bootCollar.position.set(0, -0.588, -0.008);
    legPivot.add(bootCollar);

    // Boot front white laces
    for (let i = 0; i < 4; i++) {
      const lace = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.007, 0.012), soleMat);
      lace.position.set(0, -0.625 - i * 0.042, 0.061);
      legPivot.add(lace);
    }

    // Rounded sculpted boot toebox & rubber sole
    const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.145, 8, 12), bootMat);
    foot.rotation.x = Math.PI / 2;
    foot.scale.set(1.08, 0.96, 0.84);
    foot.position.set(0, -0.822, 0.052);
    foot.castShadow = true;
    legPivot.add(foot);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.114, 0.022, 0.258), soleMat);
    sole.position.set(0, -0.868, 0.052);
    legPivot.add(sole);

    return legPivot;
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  hips.add(leftLeg, rightLeg);

  // Upper Torso — continuous sculpted athletic V-taper LatheGeometry!
  const torso = new THREE.Group();
  torso.position.y = 0.09;
  hips.add(torso);

  const torsoGeo = makeLathe(
    [
      [0.158, 0.0],
      [0.164, 0.075],
      [0.172, 0.155],
      [0.194, 0.235],
      [0.228, 0.325],
      [0.252, 0.415],
      [0.238, 0.482],
      [0.168, 0.525],
      [0.092, 0.558],
    ],
    28,
    1.12,
    0.74,
  );
  const torsoMesh = new THREE.Mesh(torsoGeo, torsoSkinMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torso.add(torsoMesh);

  // Sculpted pectoral mass blending seamlessly into torso
  const pecGeo = new THREE.SphereGeometry(0.116, 20, 14);
  pecGeo.scale(1.18, 0.74, 0.64);
  const leftPec = new THREE.Mesh(pecGeo, skinMat);
  leftPec.position.set(-0.1, 0.398, 0.125);
  leftPec.rotation.y = -0.14;
  leftPec.castShadow = true;
  const rightPec = new THREE.Mesh(pecGeo, skinMat);
  rightPec.position.set(0.1, 0.398, 0.125);
  rightPec.rotation.y = 0.14;
  rightPec.castShadow = true;
  torso.add(leftPec, rightPec);

  // Subtle clavicle ridge highlights
  const clavGeo = new THREE.CapsuleGeometry(0.014, 0.13, 6, 10);
  clavGeo.rotateZ(Math.PI / 2);
  const lClav = new THREE.Mesh(clavGeo, skinMat);
  lClav.position.set(-0.102, 0.486, 0.096);
  lClav.rotation.z = 0.13;
  const rClav = new THREE.Mesh(clavGeo, skinMat);
  rClav.position.set(0.102, 0.486, 0.096);
  rClav.rotation.z = -0.13;
  torso.add(lClav, rClav);

  // Sculpted upper trapezius & athletic neck
  const trapsGeo = makeLathe(
    [
      [0.215, 0.49],
      [0.145, 0.545],
      [0.088, 0.595],
    ],
    20,
    1.16,
    0.78,
  );
  const traps = new THREE.Mesh(trapsGeo, skinMat);
  torso.add(traps);

  const neckGeo = makeLathe(
    [
      [0.084, 0.55],
      [0.072, 0.61],
      [0.068, 0.67],
    ],
    18,
    0.96,
    0.98,
  );
  const neck = new THREE.Mesh(neckGeo, skinMat);
  neck.castShadow = true;
  torso.add(neck);

  // PHOTOREALISTIC HUMAN HEAD & LIVE FACIAL EXPRESSION RIG
  const head = new THREE.Group();
  head.position.set(0, 0.706, 0.018);
  torso.add(head);

  const skullGeo = new THREE.SphereGeometry(0.125, 28, 22);
  skullGeo.scale(0.91, 1.07, 1.02);
  const skull = new THREE.Mesh(skullGeo, faceSkinMat);
  skull.castShadow = true;
  skull.receiveShadow = true;
  head.add(skull);

  // Sculpted cheekbones
  [-0.07, 0.07].forEach((cx) => {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 10), faceSkinMat);
    cheek.position.set(cx, -0.012, 0.082);
    cheek.scale.set(1.12, 0.78, 0.85);
    head.add(cheek);
  });

  // Sculpted brow ridge bone
  const browBone = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.115, 6, 10), faceSkinMat);
  browBone.rotateZ(Math.PI / 2);
  browBone.position.set(0, 0.037, 0.102);
  head.add(browBone);

  // Articulated dark eyebrows (expression driven!)
  const browMat = new THREE.MeshStandardMaterial({ color: a.hairHex, roughness: 0.86 });
  const leftBrow = new THREE.Mesh(new THREE.CapsuleGeometry(0.0055, 0.042, 4, 8), browMat);
  leftBrow.rotateZ(Math.PI / 2);
  leftBrow.position.set(-0.041, 0.039, 0.121);
  leftBrow.rotation.z = Math.PI / 2 - 0.14;
  const rightBrow = new THREE.Mesh(new THREE.CapsuleGeometry(0.0055, 0.042, 4, 8), browMat);
  rightBrow.rotateZ(Math.PI / 2);
  rightBrow.position.set(0.041, 0.039, 0.121);
  rightBrow.rotation.z = Math.PI / 2 + 0.14;
  head.add(leftBrow, rightBrow);

  // Realistic sculpted nose bridge + flared nostrils + tip
  const noseBridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.044, 6, 10), faceSkinMat);
  noseBridge.position.set(0, 0.002, 0.121);
  noseBridge.rotation.x = -0.34;
  head.add(noseBridge);

  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), faceSkinMat);
  noseTip.position.set(0, -0.022, 0.132);
  noseTip.scale.set(1.06, 0.86, 0.96);
  head.add(noseTip);

  [-0.014, 0.014].forEach((nx) => {
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 6), faceSkinMat);
    nostril.position.set(nx, -0.027, 0.123);
    head.add(nostril);
  });

  // Sculpted ears with subtle inner shadow recess
  const earGeo = new THREE.SphereGeometry(0.028, 12, 10);
  earGeo.scale(0.38, 1.15, 0.72);
  const leftEar = new THREE.Mesh(earGeo, faceSkinMat);
  leftEar.position.set(-0.114, 0.002, -0.01);
  const rightEar = new THREE.Mesh(earGeo, faceSkinMat);
  rightEar.position.set(0.114, 0.002, -0.01);
  head.add(leftEar, rightEar);

  // GLOSSY CORNEAL EYES (sclera, dark iris, wet specular clearcoat cornea + blinking/wincing upper lids!)
  const scleraMat = new THREE.MeshPhysicalMaterial({
    color: 0xf2f0ea,
    roughness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const irisMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b2a1c,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x050608 });

  const makeEye = (ex: number): THREE.Mesh => {
    const ew = new THREE.Mesh(new THREE.SphereGeometry(0.0155, 14, 12), scleraMat);
    ew.position.set(ex, 0.018, 0.108);
    ew.scale.set(1.14, 0.72, 0.65);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0092, 12, 10), irisMat);
    iris.position.set(ex, 0.018, 0.1155);
    iris.scale.set(1, 1, 0.52);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0052, 10, 8), pupilMat);
    pupil.position.set(ex, 0.018, 0.119);
    pupil.scale.set(1, 1, 0.5);

    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.012, 0.022), faceSkinMat);
    lid.position.set(ex, 0.028, 0.115);
    head.add(ew, iris, pupil, lid);
    return lid;
  };
  const upperLidL = makeEye(-0.04);
  const upperLidR = makeEye(0.04);

  // Articulated Jaw Group (opens when shouting/throwing punches, grimacing on hits, gasping when tired!)
  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, -0.026, 0.024);
  head.add(jawGroup);

  const jawGeo = makeLathe(
    [
      [0.056, -0.088],
      [0.072, -0.06],
      [0.086, -0.02],
      [0.092, 0.01],
    ],
    18,
    0.95,
    1.0,
  );
  const jaw = new THREE.Mesh(jawGeo, faceSkinMat);
  jawGroup.add(jaw);

  const lipMat = new THREE.MeshPhysicalMaterial({
    color: a.skinShadowHex,
    roughness: 0.44,
    clearcoat: 0.22,
  });
  const lip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.044, 4, 8), lipMat);
  lip.rotateZ(Math.PI / 2);
  lip.position.set(0, -0.038, 0.082);
  jawGroup.add(lip);

  const mouthGuardMat = new THREE.MeshPhysicalMaterial({
    color: a.trunksAccentHex,
    roughness: 0.22,
    clearcoat: 0.85,
  });
  const mouthGuard = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.011, 0.022), mouthGuardMat);
  mouthGuard.position.set(0, -0.035, 0.082);
  jawGroup.add(mouthGuard);

  // Fighter-specific sculpted hair + facial hair
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.127, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat,
  );
  hairCap.scale.set(0.93, 1.08, 1.03);
  hairCap.position.set(0, 0.018, -0.008);
  head.add(hairCap);

  if (a.hairStyle === 'slick') {
    const slickBack = new THREE.Mesh(new THREE.BoxGeometry(0.162, 0.04, 0.166), hairMat);
    slickBack.position.set(0, 0.106, -0.018);
    slickBack.rotation.x = -0.2;
    head.add(slickBack);
    // Full champion beard sculpted on jawGroup so it moves with the mouth!
    const beard = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.056, 0.064, 14), hairMat);
    beard.scale.set(0.97, 1, 0.86);
    beard.position.set(0, -0.064, 0.028);
    jawGroup.add(beard);
  } else if (a.hairStyle === 'braids') {
    const beadMat = new THREE.MeshStandardMaterial({ color: 0xd8b566, metalness: 0.85, roughness: 0.24 });
    for (let i = -2; i <= 2; i++) {
      const braid = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.16, 6, 8), hairMat);
      braid.position.set(i * 0.031, 0.11, -0.028);
      braid.rotation.x = Math.PI * 0.48;
      head.add(braid);
      const bead = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.014, 8), beadMat);
      bead.rotation.x = Math.PI / 2;
      bead.position.set(i * 0.031, 0.052, -0.115);
      head.add(bead);
    }
  } else if (a.hairStyle === 'fade') {
    const topFade = new THREE.Mesh(new THREE.CylinderGeometry(0.094, 0.105, 0.028, 18), hairMat);
    topFade.position.set(0, 0.123, -0.005);
    head.add(topFade);
  }

  // Sculpted Muscular Arms + Wrapped Wrists + Real Stitched Leather Gloves
  const buildArm = (
    side: -1 | 1,
  ): { shoulder: THREE.Group; elbow: THREE.Group; gloveMesh: THREE.Mesh } => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.292, 0.448, 0.0);

    const delt = new THREE.Mesh(new THREE.SphereGeometry(0.095, 20, 14), skinMat);
    delt.scale.set(1.04, 1.08, 0.96);
    delt.castShadow = true;
    shoulder.add(delt);

    // Sculpted bicep / tricep upper arm
    const upperGeo = makeLathe(
      [
        [0.052, -0.275],
        [0.068, -0.18],
        [0.072, -0.11],
        [0.064, -0.03],
      ],
      18,
      0.98,
      1.04,
    );
    const upper = new THREE.Mesh(upperGeo, skinMat);
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.28, 0);
    shoulder.add(elbow);

    // Sculpted tapered forearm with realistic muscle belly flare
    const forearmGeo = makeLathe(
      [
        [0.043, 0.21],
        [0.052, 0.14],
        [0.06, 0.07],
        [0.052, 0.0],
      ],
      18,
      0.96,
      1.02,
    );
    forearmGeo.rotateX(Math.PI / 2);
    const forearm = new THREE.Mesh(forearmGeo, skinMat);
    forearm.castShadow = true;
    elbow.add(forearm);

    const wristWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.051, 0.047, 0.07, 16), wrapMat);
    wristWrap.rotation.x = Math.PI / 2;
    wristWrap.position.set(0, 0, 0.228);
    elbow.add(wristWrap);

    const { group: gloveGroup, mainMesh } = makeGloveGroup(
      a.gloveHex,
      a.gloveTrimHex,
      0xebe8e0,
      textures,
      side === -1,
    );
    gloveGroup.position.set(0, 0.004, 0.355);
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
    face: {
      leftBrow,
      rightBrow,
      upperLidL,
      upperLidR,
      jawGroup,
      mouthGuard,
      faceSkinMat,
      baseSkinColor,
      flushColor,
    },
    leftShoulder: leftArmBuilt.shoulder,
    leftElbow: leftArmBuilt.elbow,
    rightShoulder: rightArmBuilt.shoulder,
    rightElbow: rightArmBuilt.elbow,
    leftLeg,
    rightLeg,
    gloveLeftMesh: leftArmBuilt.gloveMesh,
    gloveRightMesh: rightArmBuilt.gloveMesh,
    skinMat,
    torsoSkinMat,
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

  // Ultra-detailed close-up sweaty forearms (player sees these every single frame!)
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: a.skinHex,
    map: textures.skinMap,
    normalMap: textures.skinNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.56,
    roughnessMap: textures.skinRough,
    metalness: 0.02,
    clearcoat: 0.42,
    clearcoatRoughness: 0.24,
    sheen: 0.16,
    sheenColor: new THREE.Color(0xffbfa0),
    envMapIntensity: 1.22,
  });

  const wrapMat = new THREE.MeshStandardMaterial({
    color: 0xece8df,
    map: textures.wrapMap,
    normalMap: textures.wrapNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.92,
  });

  const makeArm = (side: -1 | 1): { arm: THREE.Group; glove: THREE.Group } => {
    const arm = new THREE.Group();

    const forearmGeo = makeLathe(
      [
        [0.056, -0.02],
        [0.064, 0.1],
        [0.072, 0.22],
        [0.066, 0.36],
        [0.058, 0.44],
      ],
      20,
      0.95,
      1.02,
    );
    forearmGeo.rotateX(Math.PI / 2);
    const forearm = new THREE.Mesh(forearmGeo, skinMat);
    forearm.position.set(0, -0.022, 0.09);
    arm.add(forearm);

    // Layered white spiral gauze wrist wrap
    const tape = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.058, 0.095, 18), wrapMat);
    tape.rotation.x = Math.PI / 2;
    tape.position.set(0, -0.015, 0.125);
    arm.add(tape);

    const { group: glove } = makeGloveGroup(
      a.gloveHex,
      a.gloveTrimHex,
      0xece8df,
      textures,
      side === -1,
    );
    glove.scale.setScalar(1.26);
    glove.position.set(0, 0.01, -0.02);
    glove.rotation.set(-0.26, side * -0.18, side * -0.2);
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
    skinMat,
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
  const p = Math.min(1, progress);
  // Punch snaps out fast with realistic hip snap & smooth recovery curve
  const ext = p < 0.38 ? Math.sin((p / 0.38) * Math.PI * 0.5) : Math.cos(((p - 0.38) / 0.62) * Math.PI * 0.5);
  if (punch === 'jab') {
    rig.leftShoulder.rotation.set(-0.32 - ext * 1.02, ext * 0.16, 0.18);
    rig.leftElbow.rotation.set(-1.35 + ext * 1.28, 0, 0);
    rig.torso.rotation.y = -ext * 0.34;
    rig.torso.rotation.x = ext * 0.08;
  } else if (punch === 'cross') {
    rig.rightShoulder.rotation.set(-0.32 - ext * 1.12, -ext * 0.2, -0.18);
    rig.rightElbow.rotation.set(-1.35 + ext * 1.32, 0, 0);
    rig.torso.rotation.y = ext * 0.48;
    rig.torso.rotation.x = ext * 0.12;
  } else if (punch === 'left_hook') {
    rig.leftShoulder.rotation.set(-1.18, -0.64 + ext * 1.25, 0.45);
    rig.leftElbow.rotation.set(-1.08, 0.58, 0);
    rig.torso.rotation.y = -ext * 0.62;
  } else if (punch === 'right_hook') {
    rig.rightShoulder.rotation.set(-1.18, 0.64 - ext * 1.25, -0.45);
    rig.rightElbow.rotation.set(-1.08, -0.58, 0);
    rig.torso.rotation.y = ext * 0.62;
  } else if (punch === 'uppercut') {
    rig.rightShoulder.rotation.set(-0.08 - ext * 1.62, 0, -0.14);
    rig.rightElbow.rotation.set(-1.42 + ext * 0.54, 0, 0);
    rig.torso.rotation.y = ext * 0.38;
    rig.torso.rotation.x = -ext * 0.2;
  }
}

import * as THREE from 'three';
import { ProceduralTextureSet } from './textures';

export interface ArenaBuildResult {
  group: THREE.Group;
  ropeMeshes: THREE.Mesh[];
  crowdFlashes: THREE.Points;
  update: (time: number, ropeShake: number) => void;
  dispose: () => void;
}

// Bake a bespoke Boxing Arena Global Illumination / IBL environment map once at boot
// (Zero per-frame GPU cost — gives authentic stadium reflections on leather, sweat, steel & eyes!)
function buildArenaEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x06080f);

  const panelGeo = new THREE.PlaneGeometry(1, 1);

  // Overhead blazing warm championship light bank
  const overhead = new THREE.Mesh(
    panelGeo,
    new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 4.0, 3.2), side: THREE.DoubleSide }),
  );
  overhead.position.set(0, 8, 0);
  overhead.rotation.x = Math.PI / 2;
  overhead.scale.set(9, 9, 1);
  envScene.add(overhead);

  // Surrounding stadium cool rim LED strips
  const coolMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.95, 1.35, 2.4),
    side: THREE.DoubleSide,
  });
  [
    { p: [0, 3.5, -14], r: [0, 0, 0] },
    { p: [0, 3.5, 14], r: [0, Math.PI, 0] },
    { p: [-14, 3.5, 0], r: [0, Math.PI / 2, 0] },
    { p: [14, 3.5, 0], r: [0, -Math.PI / 2, 0] },
  ].forEach((cfg) => {
    const m = new THREE.Mesh(panelGeo, coolMat);
    m.position.set(cfg.p[0], cfg.p[1], cfg.p[2]);
    m.rotation.set(cfg.r[0], cfg.r[1], cfg.r[2]);
    m.scale.set(20, 2.6, 1);
    envScene.add(m);
  });

  // Subtle red & blue corner bounce glow panels
  const redBounce = new THREE.Mesh(
    panelGeo,
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 0.35, 0.35), side: THREE.DoubleSide }),
  );
  redBounce.position.set(-7, 2, 7);
  redBounce.lookAt(0, 2, 0);
  redBounce.scale.set(5, 3, 1);
  envScene.add(redBounce);

  const blueBounce = new THREE.Mesh(
    panelGeo,
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.32, 0.72, 2.0), side: THREE.DoubleSide }),
  );
  blueBounce.position.set(7, 2, -7);
  blueBounce.lookAt(0, 2, 0);
  blueBounce.scale.set(5, 3, 1);
  envScene.add(blueBounce);

  // Warm canvas bounce floor
  const floorBounce = new THREE.Mesh(
    panelGeo,
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 0.68, 0.56), side: THREE.DoubleSide }),
  );
  floorBounce.position.set(0, -4, 0);
  floorBounce.rotation.x = -Math.PI / 2;
  floorBounce.scale.set(14, 14, 1);
  envScene.add(floorBounce);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(envScene, 0.035).texture;
  pmrem.dispose();

  envScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      (obj.material as THREE.Material).dispose();
    }
  });
  return envTex;
}

export function buildBoxingArena(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
  isMobile = false,
): ArenaBuildResult {
  const group = new THREE.Group();

  const arenaEnv = buildArenaEnvironment(renderer);
  scene.environment = arenaEnv;
  scene.background = new THREE.Color(0x05070c);
  scene.fog = new THREE.FogExp2(0x05070c, 0.038);

  // Cinematic 3-point + Canvas Bounce + Corner Accent Lighting Rig
  const hemi = new THREE.HemisphereLight(0xaac4f2, 0x3b2c20, 0.92);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.55);
  keyLight.position.set(2.8, 9.8, 4.0);
  keyLight.castShadow = !isSoftwareGl;
  if (!isSoftwareGl) {
    const shadowSize = isMobile ? 1024 : 2048;
    keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    keyLight.shadow.camera.left = -3.8;
    keyLight.shadow.camera.right = 3.8;
    keyLight.shadow.camera.top = 3.8;
    keyLight.shadow.camera.bottom = -3.8;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 18;
    keyLight.shadow.bias = -0.00045;
    keyLight.shadow.normalBias = 0.022;
    keyLight.shadow.radius = 2.6;
  }
  scene.add(keyLight);

  // Razor-sharp cool stadium rim light sculpting wet shoulders, ears, and gloves
  const rimLight = new THREE.DirectionalLight(0x6da4ff, 1.65);
  rimLight.position.set(-3.4, 5.8, -5.8);
  scene.add(rimLight);

  // Soft warm canvas bounce fill
  const fillLight = new THREE.DirectionalLight(0xffddb0, 0.62);
  fillLight.position.set(-2.5, 2.8, 5.4);
  scene.add(fillLight);

  // Subtle fight-night corner color washes (low-range, fast decay)
  const redCornerLight = new THREE.PointLight(0xd8323e, 5.5, 6.2, 2);
  redCornerLight.position.set(-2.45, 1.8, 2.45);
  scene.add(redCornerLight);

  const blueCornerLight = new THREE.PointLight(0x2868e8, 5.5, 6.2, 2);
  blueCornerLight.position.set(2.45, 1.8, -2.45);
  scene.add(blueCornerLight);

  // Dark glossy arena floor around the raised ring
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x0a0d14,
    roughness: 0.72,
    metalness: 0.16,
  });
  const arenaFloor = new THREE.Mesh(new THREE.CircleGeometry(38, 36), floorMat);
  arenaFloor.rotation.x = -Math.PI / 2;
  arenaFloor.position.y = -0.95;
  group.add(arenaFloor);

  // Elevated Championship Ring Platform with draped stitched apron banner
  const apronMat = new THREE.MeshStandardMaterial({
    map: textures.ringApronMap,
    roughness: 0.56,
    metalness: 0.14,
  });
  const topBottomMat = new THREE.MeshStandardMaterial({ color: 0x10141c, roughness: 0.85 });
  const platform = new THREE.Mesh(new THREE.BoxGeometry(6.64, 0.95, 6.64), [
    apronMat,
    apronMat,
    topBottomMat,
    topBottomMat,
    apronMat,
    apronMat,
  ]);
  platform.position.y = -0.49;
  platform.receiveShadow = true;
  group.add(platform);

  // Ring Canvas Mat (REAL normal map + roughness sweat variation + baked AO via uv2!)
  const matGeo = new THREE.BoxGeometry(6.5, 0.03, 6.5);
  matGeo.setAttribute('uv2', matGeo.attributes.uv);
  const canvasMat = new THREE.MeshStandardMaterial({
    map: textures.ringCanvasMap,
    normalMap: textures.ringCanvasNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.9,
    roughnessMap: textures.ringCanvasRough,
    aoMap: textures.ringCanvasAo,
    aoMapIntensity: 0.85,
    metalness: 0.02,
  });
  const matMesh = new THREE.Mesh(matGeo, canvasMat);
  matMesh.position.y = -0.015;
  matMesh.receiveShadow = true;
  group.add(matMesh);

  // Shared Metals
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xcfd6e0,
    roughness: 0.18,
    metalness: 0.94,
  });
  const steelDarkMat = new THREE.MeshStandardMaterial({
    color: 0x1a202c,
    roughness: 0.42,
    metalness: 0.84,
  });
  const towelMat = new THREE.MeshStandardMaterial({
    color: 0xe6e3da,
    roughness: 0.95,
    metalness: 0.0,
  });

  // Corner stools, steel entry steps, chrome spit/ice buckets & draped towels
  [
    { bx: -2.54, bz: 2.54, sx: -3.65, sz: 3.65, rot: -Math.PI * 0.25 },
    { bx: 2.54, bz: -2.54, sx: 3.65, sz: -3.65, rot: Math.PI * 0.75 },
  ].forEach((c) => {
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.095, 0.25, 14), chromeMat);
    bucket.position.set(c.bx, 0.125, c.bz);
    bucket.castShadow = true;
    group.add(bucket);

    // Draped white corner towel on bucket rim
    const towel = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.03), towelMat);
    towel.position.set(c.bx + 0.08, 0.18, c.bz + 0.08);
    towel.rotation.y = c.rot;
    group.add(towel);

    // Steel entry stairs descending from ring apron
    for (let s = 0; s < 3; s++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.06, 0.24), steelDarkMat);
      const dist = 3.55 + s * 0.26;
      step.position.set(
        Math.sign(c.sx) * dist * 0.72,
        -0.25 - s * 0.22,
        Math.sign(c.sz) * dist * 0.72,
      );
      step.rotation.y = c.rot;
      group.add(step);
    }
  });

  // 4 Steel Corner Posts + Threaded Turnbuckles + Glossy Vinyl Cushions
  const postRadius = 0.082;
  const postOffset = 2.86;
  const cornerConfigs = [
    { x: -postOffset, z: postOffset, color: 0xb6222c },
    { x: postOffset, z: -postOffset, color: 0x1d4b9c },
    { x: postOffset, z: postOffset, color: 0xe6e8ed },
    { x: -postOffset, z: -postOffset, color: 0xe6e8ed },
  ];

  const ropeHeights = [0.42, 0.72, 1.02, 1.32];
  const ropeColors = [0xb6222c, 0xe8eaef, 0xe8eaef, 0x1f4ea0];
  const ropeMeshes: THREE.Mesh[] = [];

  const postGeo = new THREE.CylinderGeometry(postRadius, postRadius, 2.52, 16);
  const capGeo = new THREE.SphereGeometry(0.096, 14, 10);
  const padGeo = new THREE.CylinderGeometry(0.066, 0.064, 0.3, 14);
  const boltGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.26, 8);

  for (const cc of cornerConfigs) {
    const post = new THREE.Mesh(postGeo, steelDarkMat);
    post.position.set(cc.x, 0.31, cc.z);
    group.add(post);

    const padMat = new THREE.MeshPhysicalMaterial({
      color: cc.color,
      roughness: 0.36,
      metalness: 0.08,
      clearcoat: 0.52,
      clearcoatRoughness: 0.24,
    });
    const cap = new THREE.Mesh(capGeo, padMat);
    cap.position.set(cc.x, 1.56, cc.z);
    group.add(cap);

    const toCenterAngle = Math.atan2(-cc.x, -cc.z);
    for (const ry of ropeHeights) {
      // Chrome threaded turnbuckle rod connecting post to pad
      const rod = new THREE.Mesh(boltGeo, chromeMat);
      rod.rotation.set(Math.PI / 2, 0, -toCenterAngle);
      rod.position.set(
        cc.x + Math.sin(toCenterAngle) * 0.14,
        ry,
        cc.z + Math.cos(toCenterAngle) * 0.14,
      );
      group.add(rod);

      // Glossy vinyl corner cushion pad
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.rotation.set(Math.PI / 2, 0, -toCenterAngle);
      pad.position.set(
        cc.x + Math.sin(toCenterAngle) * 0.3,
        ry,
        cc.z + Math.cos(toCenterAngle) * 0.3,
      );
      pad.castShadow = true;
      group.add(pad);
    }
  }

  // 16 Braided Normal-Mapped Ring Ropes + Vertical Spacer Straps
  const ropeSpan = postOffset * 2 - 0.14;
  const ropeGeo = new THREE.CylinderGeometry(0.025, 0.025, ropeSpan, 12);
  ropeGeo.rotateZ(Math.PI / 2);

  ropeHeights.forEach((ry, tierIdx) => {
    const rMat = new THREE.MeshPhysicalMaterial({
      color: ropeColors[tierIdx],
      normalMap: textures.ropeBraidNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.48,
      metalness: 0.08,
      clearcoat: 0.22,
    });

    const sides: Array<{ x: number; z: number; rotY: number }> = [
      { x: 0, z: postOffset, rotY: 0 },
      { x: 0, z: -postOffset, rotY: 0 },
      { x: -postOffset, z: 0, rotY: Math.PI / 2 },
      { x: postOffset, z: 0, rotY: Math.PI / 2 },
    ];
    for (const s of sides) {
      const mesh = new THREE.Mesh(ropeGeo, rMat);
      mesh.position.set(s.x, ry, s.z);
      mesh.rotation.y = s.rotY;
      mesh.userData.baseY = ry;
      group.add(mesh);
      ropeMeshes.push(mesh);
    }
  });

  // Vertical woven spacer straps joining all 4 ropes (signature pro-ring detail!)
  const strapMat = new THREE.MeshStandardMaterial({ color: 0xe6e8ed, roughness: 0.72 });
  const strapGeo = new THREE.BoxGeometry(0.058, 0.94, 0.052);
  [-1.15, 1.15].forEach((offset) => {
    [
      [offset, postOffset],
      [offset, -postOffset],
      [postOffset, offset],
      [-postOffset, offset],
    ].forEach(([sx, sz]) => {
      const strap = new THREE.Mesh(strapGeo, strapMat);
      strap.position.set(sx, 0.87, sz);
      group.add(strap);
    });
  });

  // Ringside Broadcast Press Table edge glow (subtle environmental storytelling)
  const screenMat = new THREE.MeshBasicMaterial({ color: 0x3b6cb8 });
  [-1.6, 0, 1.6].forEach((tx) => {
    const mon = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.24, 0.04), screenMat);
    mon.position.set(tx, -0.45, -3.95);
    group.add(mon);
  });

  // Overhead Steel Space-Frame Box Truss + Angled Spotlight Cans + Optical Bokeh Flares
  [
    { x: 0, z: 3.1, w: 6.5, d: 0.28 },
    { x: 0, z: -3.1, w: 6.5, d: 0.28 },
    { x: -3.1, z: 0, w: 0.28, d: 6.3 },
    { x: 3.1, z: 0, w: 0.28, d: 6.3 },
  ].forEach((b) => {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(b.w, 0.3, b.d), steelDarkMat);
    bar.position.set(b.x, 6.2, b.z);
    group.add(bar);
  });

  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff8ea });
  const housingGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.22, 10);
  const bulbGeo = new THREE.CircleGeometry(0.17, 10);
  bulbGeo.rotateX(Math.PI / 2);

  const flareMat = new THREE.SpriteMaterial({
    map: textures.flareSprite,
    color: 0xffeed0,
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  [-2.1, -0.7, 0.7, 2.1].forEach((lx) => {
    [-2.5, 2.5].forEach((lz) => {
      const housing = new THREE.Mesh(housingGeo, steelDarkMat);
      housing.position.set(lx, 6.0, lz);
      group.add(housing);

      const bulb = new THREE.Mesh(bulbGeo, lampMat);
      bulb.position.set(lx, 5.88, lz);
      group.add(bulb);

      const flare = new THREE.Sprite(flareMat);
      flare.position.set(lx, 5.82, lz);
      flare.scale.set(1.5, 1.5, 1);
      group.add(flare);
    });
  });

  // Layered Volumetric Overhead Arena Light Haze Cone
  const coneGeo = new THREE.ConeGeometry(4.6, 6.8, 24, 1, true);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xffe6bc,
    transparent: true,
    opacity: 0.036,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const lightCone = new THREE.Mesh(coneGeo, coneMat);
  lightCone.position.y = 3.25;
  group.add(lightCone);

  // Subtle Floating Illuminated Dust / Haze Motes
  const moteCount = 60;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 6.8;
    motePos[i * 3 + 1] = 0.55 + Math.random() * 4.8;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * 6.8;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    map: textures.flareSprite,
    color: 0xfff0d4,
    size: 0.085,
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dustMotes = new THREE.Points(moteGeo, moteMat);
  group.add(dustMotes);

  // Tiered Arena Bowl Enclosure
  const bowlMat = new THREE.MeshStandardMaterial({
    color: 0x0b0f17,
    roughness: 0.96,
    metalness: 0.02,
    side: THREE.BackSide,
  });
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(24, 10, 14.5, 28, 1, true), bowlMat);
  bowl.position.y = 5.4;
  group.add(bowl);

  // Glowing 360° Arena LED Fascia Ribbon Banners (instant authentic Vegas PPV atmosphere!)
  const ledMat = new THREE.MeshBasicMaterial({
    map: textures.ledBannerMap,
    side: THREE.BackSide,
  });
  const lowerLed = new THREE.Mesh(new THREE.CylinderGeometry(12.8, 12.8, 0.72, 36, 1, true), ledMat);
  lowerLed.position.y = 2.15;
  group.add(lowerLed);

  const upperLed = new THREE.Mesh(new THREE.CylinderGeometry(18.5, 18.5, 0.92, 36, 1, true), ledMat);
  upperLed.position.y = 5.15;
  group.add(upperLed);

  // Compound Silhouette Instanced Crowd (220 spectators — 1 draw call, zero lag!)
  const crowdCount = isMobile ? 160 : 220;
  const personGeo = new THREE.CylinderGeometry(0.2, 0.28, 0.92, 7);
  const personMat = new THREE.MeshStandardMaterial({
    color: 0x262d3d,
    roughness: 0.88,
    metalness: 0.04,
  });
  const crowd = new THREE.InstancedMesh(personGeo, personMat, crowdCount);
  const dummy = new THREE.Object3D();
  const cColor = new THREE.Color();
  for (let i = 0; i < crowdCount; i++) {
    const tier = Math.floor(Math.random() * 4);
    const radius = 8.4 + tier * 2.4 + (Math.random() - 0.5) * 0.45;
    const angle = (i / crowdCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
    const scale = 0.86 + Math.random() * 0.28;
    dummy.position.set(
      Math.cos(angle) * radius,
      -0.32 + tier * 0.82,
      Math.sin(angle) * radius,
    );
    dummy.scale.set(scale, scale, scale);
    dummy.rotation.y = Math.atan2(-dummy.position.x, -dummy.position.z);
    dummy.updateMatrix();
    crowd.setMatrixAt(i, dummy.matrix);

    const warmCrowd = Math.random() > 0.78;
    if (warmCrowd) {
      cColor.setRGB(0.22 + Math.random() * 0.12, 0.12 + Math.random() * 0.06, 0.14);
    } else {
      const shade = 0.09 + Math.random() * 0.16;
      cColor.setRGB(shade, shade * 1.06, shade * 1.24);
    }
    crowd.setColorAt(i, cColor);
  }
  crowd.instanceMatrix.needsUpdate = true;
  if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true;
  crowd.computeBoundingSphere();
  group.add(crowd);

  // Soft Optical Camera Flash Bokeh Sparks
  const flashCount = 26;
  const flashPositions = new Float32Array(flashCount * 3);
  for (let i = 0; i < flashCount; i++) {
    const r = 8.8 + Math.random() * 9.8;
    const ang = Math.random() * Math.PI * 2;
    flashPositions[i * 3] = Math.cos(ang) * r;
    flashPositions[i * 3 + 1] = 0.35 + Math.random() * 4.2;
    flashPositions[i * 3 + 2] = Math.sin(ang) * r;
  }
  const flashGeo = new THREE.BufferGeometry();
  flashGeo.setAttribute('position', new THREE.BufferAttribute(flashPositions, 3));
  const flashMat = new THREE.PointsMaterial({
    map: textures.flareSprite,
    color: 0xffffff,
    size: 0.65,
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const crowdFlashes = new THREE.Points(flashGeo, flashMat);
  group.add(crowdFlashes);

  scene.add(group);

  const update = (time: number, ropeShake: number) => {
    if (ropeShake > 0.01) {
      for (let i = 0; i < ropeMeshes.length; i++) {
        const m = ropeMeshes[i];
        const baseY = m.userData.baseY as number;
        m.position.y = baseY + Math.sin(time * 24 + i * 1.4) * ropeShake * 0.032;
      }
    }
    dustMotes.rotation.y = time * 0.024;
    // Slow championship LED ticker scroll
    textures.ledBannerMap.offset.x = (time * 0.022) % 1;
    flashMat.opacity = 0.14 + Math.max(0, Math.sin(time * 7.4) * Math.cos(time * 3.9)) * 0.72;
  };

  return {
    group,
    ropeMeshes,
    crowdFlashes,
    update,
    dispose: () => {
      scene.remove(group);
      scene.remove(hemi, keyLight, rimLight, fillLight, redCornerLight, blueCornerLight);
      arenaEnv.dispose();
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.InstancedMesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    },
  };
}

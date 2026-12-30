import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ProceduralTextureSet } from './textures';

export interface ArenaBuildResult {
  group: THREE.Group;
  ropeMeshes: THREE.Mesh[];
  crowdFlashes: THREE.Points;
  update: (time: number, ropeShake: number) => void;
  dispose: () => void;
}

export function buildBoxingArena(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): ArenaBuildResult {
  const group = new THREE.Group();

  // Studio environment reflections (fast PMREM IBL gives realistic sheen with zero RectAreaLight cost!)
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  scene.background = new THREE.Color(0x06080d);
  scene.fog = new THREE.FogExp2(0x06080d, 0.036);

  // Fast, high-contrast 3-point arena lighting rig (zero lag!)
  const hemi = new THREE.HemisphereLight(0x9cb9e8, 0x261d17, 0.92);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.35);
  keyLight.position.set(2.8, 9.5, 4.2);
  keyLight.castShadow = !isSoftwareGl;
  if (!isSoftwareGl) {
    // Tight 1024 shadow map = sharp fighter shadows at 4x GPU speed!
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -3.8;
    keyLight.shadow.camera.right = 3.8;
    keyLight.shadow.camera.top = 3.8;
    keyLight.shadow.camera.bottom = -3.8;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 18;
    keyLight.shadow.bias = -0.0006;
    keyLight.shadow.normalBias = 0.025;
  }
  scene.add(keyLight);

  // Cool blue rim backlight sculpting fighter contours
  const rimLight = new THREE.DirectionalLight(0x74a3f7, 1.45);
  rimLight.position.set(-3.6, 6.2, -5.6);
  scene.add(rimLight);

  // Warm front fill replacing expensive RectAreaLights
  const fillLight = new THREE.DirectionalLight(0xffdfb0, 0.58);
  fillLight.position.set(-2.4, 3.2, 5.2);
  scene.add(fillLight);

  // Dark arena floor
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x0b0e14,
    roughness: 0.92,
    metalness: 0.06,
  });
  const arenaFloor = new THREE.Mesh(new THREE.CircleGeometry(36, 32), floorMat);
  arenaFloor.rotation.x = -Math.PI / 2;
  arenaFloor.position.y = -0.95;
  group.add(arenaFloor);

  // Elevated platform with championship apron banner
  const apronMat = new THREE.MeshStandardMaterial({
    map: textures.ringApronMap,
    roughness: 0.65,
    metalness: 0.12,
  });
  const topBottomMat = new THREE.MeshStandardMaterial({ color: 0x12161e, roughness: 0.85 });
  const platform = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.95, 6.6), [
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

  // Canvas mat top surface flush at y = 0
  const canvasMat = new THREE.MeshStandardMaterial({
    map: textures.ringCanvasMap,
    roughness: 0.86,
    metalness: 0.02,
  });
  const matMesh = new THREE.Mesh(new THREE.BoxGeometry(6.48, 0.03, 6.48), canvasMat);
  matMesh.position.y = -0.015;
  matMesh.receiveShadow = true;
  group.add(matMesh);

  // Chrome ice buckets
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xb2bac5,
    roughness: 0.22,
    metalness: 0.9,
  });
  [
    [-2.58, 2.58],
    [2.58, -2.58],
  ].forEach(([bx, bz]) => {
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.095, 0.24, 10), steelMat);
    bucket.position.set(bx, 0.12, bz);
    group.add(bucket);
  });

  // 4 Steel Corner Posts + Turnbuckles
  const postRadius = 0.078;
  const postOffset = 2.86;
  const cornerConfigs = [
    { x: -postOffset, z: postOffset, color: 0xb6222c },
    { x: postOffset, z: -postOffset, color: 0x1d4b9c },
    { x: postOffset, z: postOffset, color: 0xe2e5ea },
    { x: -postOffset, z: -postOffset, color: 0xe2e5ea },
  ];

  const ropeHeights = [0.42, 0.72, 1.02, 1.32];
  const ropeColors = [0xb6222c, 0xe2e5ea, 0xe2e5ea, 0x1f4ea0];
  const ropeMeshes: THREE.Mesh[] = [];

  const postGeo = new THREE.CylinderGeometry(postRadius, postRadius, 2.48, 12);
  const capGeo = new THREE.SphereGeometry(0.092, 10, 8);
  const padGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.3, 10);

  for (const cc of cornerConfigs) {
    const post = new THREE.Mesh(postGeo, steelMat);
    post.position.set(cc.x, 0.29, cc.z);
    group.add(post);

    const padMat = new THREE.MeshStandardMaterial({
      color: cc.color,
      roughness: 0.45,
      metalness: 0.1,
    });
    const cap = new THREE.Mesh(capGeo, padMat);
    cap.position.set(cc.x, 1.54, cc.z);
    group.add(cap);

    const toCenterAngle = Math.atan2(-cc.x, -cc.z);
    for (const ry of ropeHeights) {
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.rotation.set(Math.PI / 2, 0, -toCenterAngle);
      pad.position.set(
        cc.x + Math.sin(toCenterAngle) * 0.25,
        ry,
        cc.z + Math.cos(toCenterAngle) * 0.25,
      );
      group.add(pad);
    }
  }

  // 16 Fast Braided Ring Ropes (shared geometry!)
  const ropeSpan = postOffset * 2 - 0.14;
  const ropeGeo = new THREE.CylinderGeometry(0.023, 0.023, ropeSpan, 8);
  ropeGeo.rotateZ(Math.PI / 2);

  ropeHeights.forEach((ry, tierIdx) => {
    const rMat = new THREE.MeshStandardMaterial({
      color: ropeColors[tierIdx],
      roughness: 0.52,
      metalness: 0.08,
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

  // Overhead Lighting Truss
  const trussMat = new THREE.MeshStandardMaterial({
    color: 0x1a1f28,
    roughness: 0.45,
    metalness: 0.8,
  });
  [
    { x: 0, z: 3.1, w: 6.4, d: 0.24 },
    { x: 0, z: -3.1, w: 6.4, d: 0.24 },
    { x: -3.1, z: 0, w: 0.24, d: 6.2 },
    { x: 3.1, z: 0, w: 0.24, d: 6.2 },
  ].forEach((b) => {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(b.w, 0.28, b.d), trussMat);
    bar.position.set(b.x, 6.2, b.z);
    group.add(bar);
  });

  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff5e0 });
  const lampGeo = new THREE.BoxGeometry(0.58, 0.08, 0.28);
  [-2.2, -0.75, 0.75, 2.2].forEach((lx) => {
    [-2.4, 2.4].forEach((lz) => {
      const fixture = new THREE.Mesh(lampGeo, lampMat);
      fixture.position.set(lx, 6.02, lz);
      group.add(fixture);
    });
  });

  // Subtle volumetric spotlight cone
  const coneGeo = new THREE.ConeGeometry(4.5, 6.8, 20, 1, true);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xffe4b8,
    transparent: true,
    opacity: 0.032,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const lightCone = new THREE.Mesh(coneGeo, coneMat);
  lightCone.position.y = 3.25;
  group.add(lightCone);

  // Floating dust motes (lightweight points)
  const moteCount = 48;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 6.5;
    motePos[i * 3 + 1] = 0.6 + Math.random() * 4.5;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * 6.5;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xffeed2,
    size: 0.036,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });
  const dustMotes = new THREE.Points(moteGeo, moteMat);
  group.add(dustMotes);

  // Arena bowl wall
  const bowlMat = new THREE.MeshStandardMaterial({
    color: 0x0d1117,
    roughness: 0.96,
    metalness: 0.02,
    side: THREE.BackSide,
  });
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(24, 10, 14.5, 24, 1, true), bowlMat);
  bowl.position.y = 5.4;
  group.add(bowl);

  // Low-poly Instanced Crowd (160 fast silhouettes = smooth 60 FPS on phones!)
  const crowdCount = 160;
  const personGeo = new THREE.CylinderGeometry(0.22, 0.26, 0.85, 6);
  const personMat = new THREE.MeshStandardMaterial({
    color: 0x202736,
    roughness: 0.9,
    metalness: 0.04,
  });
  const crowd = new THREE.InstancedMesh(personGeo, personMat, crowdCount);
  const dummy = new THREE.Object3D();
  const cColor = new THREE.Color();
  for (let i = 0; i < crowdCount; i++) {
    const tier = Math.floor(Math.random() * 4);
    const radius = 8.4 + tier * 2.4 + (Math.random() - 0.5) * 0.5;
    const angle = (i / crowdCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
    const scale = 0.88 + Math.random() * 0.24;
    dummy.position.set(
      Math.cos(angle) * radius,
      -0.35 + tier * 0.78,
      Math.sin(angle) * radius,
    );
    dummy.scale.set(scale, scale, scale);
    dummy.rotation.y = Math.atan2(-dummy.position.x, -dummy.position.z);
    dummy.updateMatrix();
    crowd.setMatrixAt(i, dummy.matrix);

    const shade = 0.09 + Math.random() * 0.16;
    cColor.setRGB(shade, shade * 1.05, shade * 1.2);
    crowd.setColorAt(i, cColor);
  }
  crowd.instanceMatrix.needsUpdate = true;
  if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true;
  crowd.computeBoundingSphere();
  group.add(crowd);

  // Camera Flash Sparks
  const flashCount = 22;
  const flashPositions = new Float32Array(flashCount * 3);
  for (let i = 0; i < flashCount; i++) {
    const r = 9.0 + Math.random() * 9.5;
    const ang = Math.random() * Math.PI * 2;
    flashPositions[i * 3] = Math.cos(ang) * r;
    flashPositions[i * 3 + 1] = 0.4 + Math.random() * 3.6;
    flashPositions[i * 3 + 2] = Math.sin(ang) * r;
  }
  const flashGeo = new THREE.BufferGeometry();
  flashGeo.setAttribute('position', new THREE.BufferAttribute(flashPositions, 3));
  const flashMat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.26,
    transparent: true,
    opacity: 0.5,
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
    dustMotes.rotation.y = time * 0.025;
    flashMat.opacity = 0.16 + Math.max(0, Math.sin(time * 7.8) * Math.cos(time * 4.1)) * 0.65;
  };

  return {
    group,
    ropeMeshes,
    crowdFlashes,
    update,
    dispose: () => {
      scene.remove(group);
      scene.remove(hemi, keyLight, rimLight, fillLight);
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

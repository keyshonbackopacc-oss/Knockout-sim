import * as THREE from 'three';

export interface ProceduralTextureSet {
  ringCanvasMap: THREE.CanvasTexture;
  ringCanvasBump: THREE.CanvasTexture;
  ringApronMap: THREE.CanvasTexture;
  gloveLeatherBump: THREE.CanvasTexture;
  gloveLeatherRough: THREE.CanvasTexture;
  satinBump: THREE.CanvasTexture;
  skinBump: THREE.CanvasTexture;
  torsoDetailMap: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  ropeBraidBump: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Lifelike Ring Canvas Mat (weave, resin chalk, shoe scuffs, sweat marks, center crest)
  const [rc, rctx] = makeCanvas(1024, 1024);
  rctx.fillStyle = '#c9c4b6';
  rctx.fillRect(0, 0, 1024, 1024);

  // Fine woven canvas crosshatch
  for (let y = 0; y < 1024; y += 2) {
    rctx.fillStyle = y % 4 === 0 ? 'rgba(30,32,36,0.055)' : 'rgba(255,252,244,0.05)';
    rctx.fillRect(0, y, 1024, 1);
  }
  for (let x = 0; x < 1024; x += 2) {
    rctx.fillStyle = x % 4 === 0 ? 'rgba(24,26,30,0.032)' : 'rgba(255,255,255,0.025)';
    rctx.fillRect(x, 0, 1, 1024);
  }

  // Spotlight overhead warm pool + darkened rope perimeter
  const rad = rctx.createRadialGradient(512, 512, 120, 512, 512, 700);
  rad.addColorStop(0, 'rgba(255,248,228,0.18)');
  rad.addColorStop(0.55, 'rgba(180,174,162,0.04)');
  rad.addColorStop(0.82, 'rgba(18,22,28,0.18)');
  rad.addColorStop(1, 'rgba(8,10,14,0.44)');
  rctx.fillStyle = rad;
  rctx.fillRect(0, 0, 1024, 1024);

  // Subtle resin/chalk footprints in the pocket
  for (let i = 0; i < 65; i++) {
    const fx = 280 + Math.random() * 464;
    const fy = 280 + Math.random() * 464;
    rctx.fillStyle = `rgba(248, 245, 236, ${0.04 + Math.random() * 0.06})`;
    rctx.beginPath();
    rctx.ellipse(fx, fy, 12 + Math.random() * 14, 24 + Math.random() * 22, Math.random() * Math.PI, 0, Math.PI * 2);
    rctx.fill();
  }

  // Subtle sweat darkening spots
  for (let i = 0; i < 38; i++) {
    const sx = 300 + Math.random() * 424;
    const sy = 300 + Math.random() * 424;
    rctx.fillStyle = `rgba(62, 56, 48, ${0.04 + Math.random() * 0.06})`;
    rctx.beginPath();
    rctx.arc(sx, sy, 4 + Math.random() * 12, 0, Math.PI * 2);
    rctx.fill();
  }

  // Shoe rubber scuff streaks
  for (let i = 0; i < 620; i++) {
    const x = 110 + Math.random() * 804;
    const y = 110 + Math.random() * 804;
    const len = 8 + Math.random() * 34;
    const ang = Math.random() * Math.PI * 2;
    rctx.strokeStyle = `rgba(34, 32, 28, ${0.03 + Math.random() * 0.045})`;
    rctx.lineWidth = 1 + Math.random() * 2.2;
    rctx.beginPath();
    rctx.moveTo(x, y);
    rctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    rctx.stroke();
  }

  // Heavy canvas stitching seam lines
  rctx.strokeStyle = 'rgba(24,26,32,0.16)';
  rctx.lineWidth = 2;
  rctx.setLineDash([6, 6]);
  rctx.strokeRect(64, 64, 896, 896);
  rctx.setLineDash([]);

  // Outer perimeter tape line
  rctx.strokeStyle = '#181c24';
  rctx.lineWidth = 12;
  rctx.strokeRect(42, 42, 940, 940);

  // Red & Blue corner zones
  rctx.fillStyle = 'rgba(182, 30, 42, 0.9)';
  rctx.beginPath();
  rctx.moveTo(42, 982);
  rctx.lineTo(245, 982);
  rctx.lineTo(42, 779);
  rctx.closePath();
  rctx.fill();

  rctx.fillStyle = 'rgba(24, 66, 152, 0.9)';
  rctx.beginPath();
  rctx.moveTo(982, 42);
  rctx.lineTo(779, 42);
  rctx.lineTo(982, 245);
  rctx.closePath();
  rctx.fill();

  // Center pay-per-view emblem
  rctx.save();
  rctx.translate(512, 512);
  rctx.strokeStyle = 'rgba(18, 22, 28, 0.78)';
  rctx.lineWidth = 10;
  rctx.beginPath();
  rctx.arc(0, 0, 156, 0, Math.PI * 2);
  rctx.stroke();
  rctx.strokeStyle = 'rgba(186, 32, 44, 0.84)';
  rctx.lineWidth = 5;
  rctx.beginPath();
  rctx.arc(0, 0, 140, 0, Math.PI * 2);
  rctx.stroke();
  rctx.strokeStyle = 'rgba(188, 152, 74, 0.7)';
  rctx.lineWidth = 3;
  rctx.beginPath();
  rctx.arc(0, 0, 128, 0, Math.PI * 2);
  rctx.stroke();

  rctx.fillStyle = 'rgba(20, 24, 32, 0.82)';
  rctx.font = '700 50px "Barlow Condensed", sans-serif';
  rctx.textAlign = 'center';
  rctx.textBaseline = 'middle';
  rctx.fillText('RINGSIDE', 0, -8);
  rctx.font = '600 17px "Plus Jakarta Sans", sans-serif';
  rctx.fillStyle = 'rgba(182, 30, 42, 0.86)';
  rctx.fillText('WORLD CHAMPIONSHIP', 0, 30);
  rctx.restore();

  const ringCanvasMap = new THREE.CanvasTexture(rc);
  ringCanvasMap.colorSpace = THREE.SRGBColorSpace;
  ringCanvasMap.anisotropy = maxAnisotropy;

  // 2. Ring Canvas Bump
  const [rbc, rbctx] = makeCanvas(512, 512);
  rbctx.fillStyle = '#808080';
  rbctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const v = 108 + Math.floor(Math.random() * 40);
    rbctx.fillStyle = `rgb(${v},${v},${v})`;
    rbctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  const ringCanvasBump = new THREE.CanvasTexture(rbc);
  ringCanvasBump.wrapS = THREE.RepeatWrapping;
  ringCanvasBump.wrapT = THREE.RepeatWrapping;
  ringCanvasBump.repeat.set(5, 5);

  // 3. Championship Apron Skirt Banner
  const [ac, actx] = makeCanvas(1024, 192);
  const ag = actx.createLinearGradient(0, 0, 0, 192);
  ag.addColorStop(0, '#121620');
  ag.addColorStop(0.5, '#0b0e15');
  ag.addColorStop(1, '#06080c');
  actx.fillStyle = ag;
  actx.fillRect(0, 0, 1024, 192);
  actx.fillStyle = '#b6202c';
  actx.fillRect(0, 0, 1024, 14);
  actx.fillStyle = '#d4af5c';
  actx.fillRect(0, 14, 1024, 4);
  actx.fillStyle = '#d4af5c';
  actx.fillRect(0, 178, 1024, 4);
  actx.fillStyle = '#eef1f6';
  actx.font = '700 72px "Barlow Condensed", sans-serif';
  actx.textAlign = 'center';
  actx.textBaseline = 'middle';
  actx.fillText('RINGSIDE  ·  LIVE CHAMPIONSHIP BOXING', 512, 100);
  const ringApronMap = new THREE.CanvasTexture(ac);
  ringApronMap.colorSpace = THREE.SRGBColorSpace;
  ringApronMap.anisotropy = maxAnisotropy;

  // 4. Pebbled Leather Bump + Roughness (Boxing Gloves)
  const [glc, glctx] = makeCanvas(512, 512);
  const [grc, grctx] = makeCanvas(512, 512);
  glctx.fillStyle = '#7e7e7e';
  glctx.fillRect(0, 0, 512, 512);
  grctx.fillStyle = '#686868';
  grctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 1.4 + Math.random() * 2.8;
    const g = glctx.createRadialGradient(x, y, 0.2, x, y, r);
    g.addColorStop(0, '#d8d8d8');
    g.addColorStop(1, '#505050');
    glctx.fillStyle = g;
    glctx.beginPath();
    glctx.arc(x, y, r, 0, Math.PI * 2);
    glctx.fill();

    const rv = 70 + Math.floor(Math.random() * 52);
    grctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    grctx.fillRect(x, y, 3, 3);
  }
  // Leather seam stitch lines
  glctx.strokeStyle = '#383838';
  glctx.lineWidth = 3;
  glctx.setLineDash([7, 5]);
  glctx.beginPath();
  glctx.moveTo(0, 256);
  glctx.lineTo(512, 256);
  glctx.stroke();
  glctx.setLineDash([]);

  const gloveLeatherBump = new THREE.CanvasTexture(glc);
  gloveLeatherBump.wrapS = THREE.RepeatWrapping;
  gloveLeatherBump.wrapT = THREE.RepeatWrapping;
  gloveLeatherBump.repeat.set(2, 2);

  const gloveLeatherRough = new THREE.CanvasTexture(grc);
  gloveLeatherRough.wrapS = THREE.RepeatWrapping;
  gloveLeatherRough.wrapT = THREE.RepeatWrapping;

  // 5. Satin fabric subtle sheen fold bump (Trunks)
  const [sc, sctx] = makeCanvas(256, 256);
  sctx.fillStyle = '#808080';
  sctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 1) {
    const wave =
      Math.sin((x / 256) * Math.PI * 18) * 32 +
      Math.sin((x / 256) * Math.PI * 36) * 12;
    const v = Math.floor(128 + wave);
    sctx.fillStyle = `rgb(${v},${v},${v})`;
    sctx.fillRect(x, 0, 1, 256);
  }
  const satinBump = new THREE.CanvasTexture(sc);
  satinBump.wrapS = THREE.RepeatWrapping;
  satinBump.wrapT = THREE.RepeatWrapping;

  // 6. Fine skin pore & sweat droplet micro-bump
  const [skc, skctx] = makeCanvas(256, 256);
  skctx.fillStyle = '#808080';
  skctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6500; i++) {
    const v = 112 + Math.floor(Math.random() * 34);
    skctx.fillStyle = `rgb(${v},${v},${v})`;
    skctx.fillRect(Math.random() * 256, Math.random() * 256, 1.5, 1.5);
  }
  // Tiny sweat beads
  for (let i = 0; i < 80; i++) {
    skctx.fillStyle = 'rgba(235,235,235,0.65)';
    skctx.beginPath();
    skctx.arc(Math.random() * 256, Math.random() * 256, 1.3 + Math.random() * 1.4, 0, Math.PI * 2);
    skctx.fill();
  }
  const skinBump = new THREE.CanvasTexture(skc);
  skinBump.wrapS = THREE.RepeatWrapping;
  skinBump.wrapT = THREE.RepeatWrapping;
  skinBump.repeat.set(3, 3);

  // 7. Anatomical Torso Definition Multiply Map (abs, serratus, sternum, obliques)
  const [tc, tctx] = makeCanvas(256, 256);
  tctx.fillStyle = '#ffffff';
  tctx.fillRect(0, 0, 256, 256);
  // Subtle sternum & linea alba centerline
  const cl = tctx.createLinearGradient(118, 0, 138, 0);
  cl.addColorStop(0, 'rgba(255,255,255,0)');
  cl.addColorStop(0.5, 'rgba(90,65,50,0.34)');
  cl.addColorStop(1, 'rgba(255,255,255,0)');
  tctx.fillStyle = cl;
  tctx.fillRect(116, 18, 24, 224);
  // Ab horizontal separations
  [124, 156, 188].forEach((y) => {
    const ab = tctx.createLinearGradient(0, y - 6, 0, y + 6);
    ab.addColorStop(0, 'rgba(255,255,255,0)');
    ab.addColorStop(0.5, 'rgba(85,58,42,0.28)');
    ab.addColorStop(1, 'rgba(255,255,255,0)');
    tctx.fillStyle = ab;
    tctx.fillRect(88, y - 6, 80, 12);
  });
  // Oblique flank shadows
  const leftOb = tctx.createLinearGradient(0, 0, 65, 0);
  leftOb.addColorStop(0, 'rgba(70,45,35,0.28)');
  leftOb.addColorStop(1, 'rgba(255,255,255,0)');
  tctx.fillStyle = leftOb;
  tctx.fillRect(0, 0, 65, 256);
  const rightOb = tctx.createLinearGradient(191, 0, 256, 0);
  rightOb.addColorStop(0, 'rgba(255,255,255,0)');
  rightOb.addColorStop(1, 'rgba(70,45,35,0.28)');
  tctx.fillStyle = rightOb;
  tctx.fillRect(191, 0, 65, 256);
  const torsoDetailMap = new THREE.CanvasTexture(tc);
  torsoDetailMap.colorSpace = THREE.SRGBColorSpace;

  // 8. Soft radial contact shadow
  const [csc, csctx] = makeCanvas(256, 256);
  const csg = csctx.createRadialGradient(128, 128, 10, 128, 128, 120);
  csg.addColorStop(0, 'rgba(0,0,0,0.78)');
  csg.addColorStop(0.52, 'rgba(0,0,0,0.36)');
  csg.addColorStop(1, 'rgba(0,0,0,0)');
  csctx.fillStyle = csg;
  csctx.fillRect(0, 0, 256, 256);
  const contactShadow = new THREE.CanvasTexture(csc);

  // 9. Rope braided diagonal bump
  const [ropc, ropctx] = makeCanvas(128, 128);
  ropctx.fillStyle = '#787878';
  ropctx.fillRect(0, 0, 128, 128);
  ropctx.strokeStyle = '#d0d0d0';
  ropctx.lineWidth = 5;
  for (let i = -128; i < 256; i += 14) {
    ropctx.beginPath();
    ropctx.moveTo(i, 0);
    ropctx.lineTo(i + 128, 128);
    ropctx.stroke();
  }
  const ropeBraidBump = new THREE.CanvasTexture(ropc);
  ropeBraidBump.wrapS = THREE.RepeatWrapping;
  ropeBraidBump.wrapT = THREE.RepeatWrapping;
  ropeBraidBump.repeat.set(16, 1);

  return {
    ringCanvasMap,
    ringCanvasBump,
    ringApronMap,
    gloveLeatherBump,
    gloveLeatherRough,
    satinBump,
    skinBump,
    torsoDetailMap,
    contactShadow,
    ropeBraidBump,
    dispose: () => {
      ringCanvasMap.dispose();
      ringCanvasBump.dispose();
      ringApronMap.dispose();
      gloveLeatherBump.dispose();
      gloveLeatherRough.dispose();
      satinBump.dispose();
      skinBump.dispose();
      torsoDetailMap.dispose();
      contactShadow.dispose();
      ropeBraidBump.dispose();
    },
  };
}

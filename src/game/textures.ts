import * as THREE from 'three';

export interface ProceduralTextureSet {
  ringCanvasMap: THREE.CanvasTexture;
  ringCanvasNormal: THREE.CanvasTexture;
  ringCanvasRough: THREE.CanvasTexture;
  ringCanvasAo: THREE.CanvasTexture;
  ringApronMap: THREE.CanvasTexture;
  gloveLeatherMap: THREE.CanvasTexture;
  gloveLeatherNormal: THREE.CanvasTexture;
  gloveLeatherRough: THREE.CanvasTexture;
  satinNormal: THREE.CanvasTexture;
  satinRough: THREE.CanvasTexture;
  skinMap: THREE.CanvasTexture;
  skinNormal: THREE.CanvasTexture;
  skinRough: THREE.CanvasTexture;
  torsoDetailMap: THREE.CanvasTexture;
  faceDetailMap: THREE.CanvasTexture;
  wrapMap: THREE.CanvasTexture;
  wrapNormal: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  ropeBraidNormal: THREE.CanvasTexture;
  ledBannerMap: THREE.CanvasTexture;
  flareSprite: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

// Fast deterministic PRNG so textures look crisp & intentional every boot
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Convert a grayscale heightfield canvas into a real tangent-space Normal Map
function heightToNormalTexture(
  srcCanvas: HTMLCanvasElement,
  strength = 2.4,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const srcCtx = srcCanvas.getContext('2d')!;
  const srcData = srcCtx.getImageData(0, 0, w, h).data;

  const [outCanvas, outCtx] = makeCanvas(w, h);
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return srcData[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);

  const tex = new THREE.CanvasTexture(outCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

export function createProceduralTextures(
  maxAnisotropy: number,
  isMobile = false,
): ProceduralTextureSet {
  const rand = mulberry32(42077);
  // Crisp high-res on desktop (2K canvas mat), fast crisp 1K on mobile phones
  const matSize = isMobile ? 1024 : 2048;
  const normScale = matSize / 1024;
  const detailSize = isMobile ? 512 : 1024;

  // 1. ULTRA-DETAILED RING CANVAS MAT (Heavy woven duck canvas, resin chalk, sweat pools, scuffs, seams)
  const [rc, rctx] = makeCanvas(matSize, matSize);
  const [rroughC, rroughCtx] = makeCanvas(512, 512);
  const [raoC, raoCtx] = makeCanvas(512, 512);

  rctx.fillStyle = '#c8c3b4';
  rctx.fillRect(0, 0, matSize, matSize);
  rroughCtx.fillStyle = '#dcdcdc'; // Mostly matte heavy cotton canvas
  rroughCtx.fillRect(0, 0, 512, 512);
  raoCtx.fillStyle = '#ffffff';
  raoCtx.fillRect(0, 0, 512, 512);

  // Subtle woven linen grain
  rctx.lineWidth = Math.max(1, normScale);
  for (let y = 0; y < matSize; y += 3 * normScale) {
    rctx.fillStyle = y % (6 * normScale) === 0 ? 'rgba(28,30,36,0.048)' : 'rgba(255,252,244,0.042)';
    rctx.fillRect(0, y, matSize, normScale);
  }
  for (let x = 0; x < matSize; x += 3 * normScale) {
    rctx.fillStyle = x % (6 * normScale) === 0 ? 'rgba(24,26,32,0.032)' : 'rgba(255,255,255,0.024)';
    rctx.fillRect(x, 0, normScale, matSize);
  }

  // Spotlight warm arena pool + perimeter shadow vignette
  const rad = rctx.createRadialGradient(
    matSize * 0.5,
    matSize * 0.5,
    matSize * 0.1,
    matSize * 0.5,
    matSize * 0.5,
    matSize * 0.68,
  );
  rad.addColorStop(0, 'rgba(255,248,228,0.22)');
  rad.addColorStop(0.5, 'rgba(180,174,162,0.04)');
  rad.addColorStop(0.8, 'rgba(16,20,26,0.22)');
  rad.addColorStop(1, 'rgba(8,10,14,0.5)');
  rctx.fillStyle = rad;
  rctx.fillRect(0, 0, matSize, matSize);

  // Ambient occlusion perimeter frame under ropes & corner turnbuckles
  const aoGrad = raoCtx.createRadialGradient(256, 256, 120, 256, 256, 330);
  aoGrad.addColorStop(0, 'rgba(255,255,255,0)');
  aoGrad.addColorStop(0.75, 'rgba(0,0,0,0.08)');
  aoGrad.addColorStop(1, 'rgba(0,0,0,0.48)');
  raoCtx.fillStyle = aoGrad;
  raoCtx.fillRect(0, 0, 512, 512);

  // Resin/chalk footprints in the pocket
  for (let i = 0; i < 85; i++) {
    const fx = matSize * (0.25 + rand() * 0.5);
    const fy = matSize * (0.25 + rand() * 0.5);
    rctx.fillStyle = `rgba(250, 247, 238, ${0.035 + rand() * 0.055})`;
    rctx.beginPath();
    rctx.ellipse(
      fx,
      fy,
      (10 + rand() * 14) * normScale,
      (22 + rand() * 24) * normScale,
      rand() * Math.PI,
      0,
      Math.PI * 2,
    );
    rctx.fill();
  }

  // Sweat darkening spots + glossy sweat roughness patches on mat
  for (let i = 0; i < 55; i++) {
    const nx = 0.28 + rand() * 0.44;
    const ny = 0.28 + rand() * 0.44;
    const sx = matSize * nx;
    const sy = matSize * ny;
    const sr = (5 + rand() * 14) * normScale;
    rctx.fillStyle = `rgba(58, 52, 46, ${0.04 + rand() * 0.065})`;
    rctx.beginPath();
    rctx.arc(sx, sy, sr, 0, Math.PI * 2);
    rctx.fill();

    // Slightly smoother wet canvas reflection where sweat lands
    rroughCtx.fillStyle = `rgba(92, 92, 92, ${0.35 + rand() * 0.35})`;
    rroughCtx.beginPath();
    rroughCtx.arc(nx * 512, ny * 512, 3 + rand() * 8, 0, Math.PI * 2);
    rroughCtx.fill();
  }

  // Boot rubber scuff streaks
  for (let i = 0; i < 780; i++) {
    const x = matSize * (0.1 + rand() * 0.8);
    const y = matSize * (0.1 + rand() * 0.8);
    const len = (8 + rand() * 38) * normScale;
    const ang = rand() * Math.PI * 2;
    rctx.strokeStyle = `rgba(32, 30, 26, ${0.028 + rand() * 0.042})`;
    rctx.lineWidth = (0.9 + rand() * 2.0) * normScale;
    rctx.beginPath();
    rctx.moveTo(x, y);
    rctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    rctx.stroke();
  }

  // Heavy stitched panel seams across the canvas
  rctx.strokeStyle = 'rgba(24,26,32,0.16)';
  rctx.lineWidth = 2 * normScale;
  rctx.setLineDash([7 * normScale, 6 * normScale]);
  rctx.strokeRect(matSize * 0.062, matSize * 0.062, matSize * 0.876, matSize * 0.876);
  // Subtle horizontal seam joints
  [0.33, 0.67].forEach((frac) => {
    rctx.beginPath();
    rctx.moveTo(matSize * 0.04, matSize * frac);
    rctx.lineTo(matSize * 0.96, matSize * frac);
    rctx.stroke();
    raoCtx.fillStyle = 'rgba(0,0,0,0.12)';
    raoCtx.fillRect(0, Math.round(512 * frac) - 1, 512, 2);
  });
  rctx.setLineDash([]);

  // Outer ring perimeter border
  rctx.strokeStyle = '#151921';
  rctx.lineWidth = 14 * normScale;
  rctx.strokeRect(matSize * 0.04, matSize * 0.04, matSize * 0.92, matSize * 0.92);

  // Red & Blue corner paint triangles
  const cStart = matSize * 0.04;
  const cEnd = matSize * 0.96;
  const cSize = matSize * 0.195;
  rctx.fillStyle = 'rgba(176, 26, 38, 0.92)';
  rctx.beginPath();
  rctx.moveTo(cStart, cEnd);
  rctx.lineTo(cStart + cSize, cEnd);
  rctx.lineTo(cStart, cEnd - cSize);
  rctx.closePath();
  rctx.fill();

  rctx.fillStyle = 'rgba(22, 62, 148, 0.92)';
  rctx.beginPath();
  rctx.moveTo(cEnd, cStart);
  rctx.lineTo(cEnd - cSize, cStart);
  rctx.lineTo(cEnd, cStart + cSize);
  rctx.closePath();
  rctx.fill();

  // Center championship emblem (keeps exact game brand: RINGSIDE)
  rctx.save();
  rctx.translate(matSize * 0.5, matSize * 0.5);
  rctx.strokeStyle = 'rgba(18, 22, 28, 0.8)';
  rctx.lineWidth = 11 * normScale;
  rctx.beginPath();
  rctx.arc(0, 0, 162 * normScale, 0, Math.PI * 2);
  rctx.stroke();

  rctx.strokeStyle = 'rgba(184, 30, 42, 0.88)';
  rctx.lineWidth = 6 * normScale;
  rctx.beginPath();
  rctx.arc(0, 0, 146 * normScale, 0, Math.PI * 2);
  rctx.stroke();

  rctx.strokeStyle = 'rgba(202, 164, 80, 0.78)';
  rctx.lineWidth = 3 * normScale;
  rctx.beginPath();
  rctx.arc(0, 0, 132 * normScale, 0, Math.PI * 2);
  rctx.stroke();

  // Subtle compass tick marks inside emblem
  rctx.strokeStyle = 'rgba(20, 24, 32, 0.42)';
  rctx.lineWidth = 2 * normScale;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    rctx.beginPath();
    rctx.moveTo(Math.cos(a) * 116 * normScale, Math.sin(a) * 116 * normScale);
    rctx.lineTo(Math.cos(a) * 127 * normScale, Math.sin(a) * 127 * normScale);
    rctx.stroke();
  }

  rctx.fillStyle = 'rgba(18, 22, 28, 0.86)';
  rctx.font = `700 ${Math.round(54 * normScale)}px "Barlow Condensed", sans-serif`;
  rctx.textAlign = 'center';
  rctx.textBaseline = 'middle';
  rctx.fillText('RINGSIDE', 0, -10 * normScale);
  rctx.font = `700 ${Math.round(16 * normScale)}px "Plus Jakarta Sans", sans-serif`;
  rctx.fillStyle = 'rgba(178, 28, 42, 0.88)';
  rctx.fillText('WORLD CHAMPIONSHIP', 0, 30 * normScale);
  rctx.restore();

  const ringCanvasMap = new THREE.CanvasTexture(rc);
  ringCanvasMap.colorSpace = THREE.SRGBColorSpace;
  ringCanvasMap.anisotropy = maxAnisotropy;

  const ringCanvasRough = new THREE.CanvasTexture(rroughC);
  const ringCanvasAo = new THREE.CanvasTexture(raoC);

  // Canvas weave heightfield -> real tangent-space normal map
  const [rbc, rbctx] = makeCanvas(512, 512);
  rbctx.fillStyle = '#808080';
  rbctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 4) {
    for (let x = 0; x < 512; x += 4) {
      const checker = ((x + y) / 4) % 2 === 0;
      const v = (checker ? 148 : 112) + Math.floor((rand() - 0.5) * 20);
      rbctx.fillStyle = `rgb(${v},${v},${v})`;
      rbctx.fillRect(x, y, 4, 4);
    }
  }
  const ringCanvasNormal = heightToNormalTexture(rbc, 2.0, 10, 10);
  ringCanvasNormal.anisotropy = maxAnisotropy;

  // 2. CHAMPIONSHIP APRON SKIRT BANNER (deep folded vinyl + stitched gold trim)
  const [ac, actx] = makeCanvas(isMobile ? 1024 : 2048, 256);
  const aw = ac.width;
  const ag = actx.createLinearGradient(0, 0, 0, 256);
  ag.addColorStop(0, '#161b26');
  ag.addColorStop(0.5, '#0b0e16');
  ag.addColorStop(1, '#05070b');
  actx.fillStyle = ag;
  actx.fillRect(0, 0, aw, 256);
  // Subtle vertical vinyl drape folds
  for (let x = 0; x < aw; x += 6) {
    const fold = Math.sin(x * 0.045) * 0.08 + Math.sin(x * 0.14) * 0.03;
    actx.fillStyle = fold > 0 ? `rgba(255,255,255,${fold * 0.4})` : `rgba(0,0,0,${-fold * 0.8})`;
    actx.fillRect(x, 0, 6, 256);
  }
  actx.fillStyle = '#b41e2a';
  actx.fillRect(0, 0, aw, 22);
  actx.fillStyle = '#d8b566';
  actx.fillRect(0, 22, aw, 6);
  actx.fillRect(0, 232, aw, 6);
  actx.fillStyle = '#f2f4f8';
  actx.font = `700 ${Math.round(aw * 0.068)}px "Barlow Condensed", sans-serif`;
  actx.textAlign = 'center';
  actx.textBaseline = 'middle';
  actx.fillText('RINGSIDE  ·  LIVE CHAMPIONSHIP BOXING', aw * 0.5, 134);
  const ringApronMap = new THREE.CanvasTexture(ac);
  ringApronMap.colorSpace = THREE.SRGBColorSpace;
  ringApronMap.anisotropy = maxAnisotropy;

  // 3. REAL PEBBLED COWHIDE LEATHER (Albedo wear + Tangent Normal + Roughness + Stitching!)
  const [glAlbedoC, glAlbedoCtx] = makeCanvas(detailSize, detailSize);
  const [glHeightC, glHeightCtx] = makeCanvas(detailSize, detailSize);
  const [grc, grctx] = makeCanvas(detailSize, detailSize);

  glAlbedoCtx.fillStyle = '#eae6e2';
  glAlbedoCtx.fillRect(0, 0, detailSize, detailSize);
  glHeightCtx.fillStyle = '#787878';
  glHeightCtx.fillRect(0, 0, detailSize, detailSize);
  grctx.fillStyle = '#626262';
  grctx.fillRect(0, 0, detailSize, detailSize);

  const lRatio = detailSize / 512;
  const pebbleCount = isMobile ? 5500 : 12000;
  for (let i = 0; i < pebbleCount; i++) {
    const x = rand() * detailSize;
    const y = rand() * detailSize;
    const r = (1.1 + rand() * 2.5) * lRatio;
    const g = glHeightCtx.createRadialGradient(x, y, 0.2, x, y, r);
    g.addColorStop(0, '#e2e2e2');
    g.addColorStop(0.75, '#7e7e7e');
    g.addColorStop(1, '#343434');
    glHeightCtx.fillStyle = g;
    glHeightCtx.beginPath();
    glHeightCtx.arc(x, y, r, 0, Math.PI * 2);
    glHeightCtx.fill();

    const tone = 212 + Math.floor(rand() * 34);
    glAlbedoCtx.fillStyle = `rgb(${tone},${tone - 2},${tone - 4})`;
    glAlbedoCtx.fillRect(x, y, 2.2 * lRatio, 2.2 * lRatio);

    // Oil-rubbed high spots are shinier, pebble valleys are rougher
    const rv = 52 + Math.floor(rand() * 82);
    grctx.fillStyle = `rgb(${rv},${rv},${rv})`;
    grctx.fillRect(x, y, 3 * lRatio, 3 * lRatio);
  }

  // Subtle leather crease wrinkles & combat knuckle scuffs
  for (let i = 0; i < 48; i++) {
    const x = rand() * detailSize;
    const y = rand() * detailSize;
    const len = (24 + rand() * 68) * lRatio;
    const ang = (rand() - 0.5) * 0.9;
    glHeightCtx.strokeStyle = 'rgba(42,42,42,0.55)';
    glHeightCtx.lineWidth = (1.2 + rand() * 1.4) * lRatio;
    glHeightCtx.beginPath();
    glHeightCtx.moveTo(x, y);
    glHeightCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    glHeightCtx.stroke();

    glAlbedoCtx.strokeStyle = 'rgba(90,82,78,0.16)';
    glAlbedoCtx.lineWidth = 1.2 * lRatio;
    glAlbedoCtx.beginPath();
    glAlbedoCtx.moveTo(x, y);
    glAlbedoCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    glAlbedoCtx.stroke();
  }

  // Double-needle stitched panel seam lines with white thread accents
  [0.25, 0.5, 0.75].forEach((frac) => {
    const sy = detailSize * frac;
    glHeightCtx.strokeStyle = '#181818';
    glHeightCtx.lineWidth = 3.5 * lRatio;
    glHeightCtx.beginPath();
    glHeightCtx.moveTo(0, sy);
    glHeightCtx.lineTo(detailSize, sy);
    glHeightCtx.stroke();

    // Raised white thread stitches flanking seam
    [-5 * lRatio, 5 * lRatio].forEach((off) => {
      glHeightCtx.strokeStyle = '#f8f8f8';
      glHeightCtx.lineWidth = 2.1 * lRatio;
      glHeightCtx.setLineDash([7 * lRatio, 6 * lRatio]);
      glHeightCtx.beginPath();
      glHeightCtx.moveTo(0, sy + off);
      glHeightCtx.lineTo(detailSize, sy + off);
      glHeightCtx.stroke();

      glAlbedoCtx.strokeStyle = 'rgba(255,250,240,0.88)';
      glAlbedoCtx.lineWidth = 1.8 * lRatio;
      glAlbedoCtx.setLineDash([7 * lRatio, 6 * lRatio]);
      glAlbedoCtx.beginPath();
      glAlbedoCtx.moveTo(0, sy + off);
      glAlbedoCtx.lineTo(detailSize, sy + off);
      glAlbedoCtx.stroke();

      grctx.strokeStyle = '#e8e8e8';
      grctx.lineWidth = 2 * lRatio;
      grctx.beginPath();
      grctx.moveTo(0, sy + off);
      grctx.lineTo(detailSize, sy + off);
      grctx.stroke();
    });
    glHeightCtx.setLineDash([]);
    glAlbedoCtx.setLineDash([]);
  });

  const gloveLeatherMap = new THREE.CanvasTexture(glAlbedoC);
  gloveLeatherMap.colorSpace = THREE.SRGBColorSpace;
  gloveLeatherMap.wrapS = THREE.RepeatWrapping;
  gloveLeatherMap.wrapT = THREE.RepeatWrapping;
  gloveLeatherMap.repeat.set(2, 2);
  gloveLeatherMap.anisotropy = maxAnisotropy;

  const gloveLeatherNormal = heightToNormalTexture(glHeightC, 3.2, 2, 2);
  gloveLeatherNormal.anisotropy = maxAnisotropy;

  const gloveLeatherRough = new THREE.CanvasTexture(grc);
  gloveLeatherRough.wrapS = THREE.RepeatWrapping;
  gloveLeatherRough.wrapT = THREE.RepeatWrapping;
  gloveLeatherRough.repeat.set(2, 2);

  // 4. SATIN BOXING TRUNKS (Pleated vertical silk folds + fine diagonal sheen roughness)
  const [sc, sctx] = makeCanvas(256, 256);
  const [srC, srCtx] = makeCanvas(256, 256);
  for (let x = 0; x < 256; x++) {
    const wave =
      Math.sin((x / 256) * Math.PI * 16) * 42 +
      Math.sin((x / 256) * Math.PI * 34) * 18;
    const v = Math.max(0, Math.min(255, Math.floor(128 + wave)));
    sctx.fillStyle = `rgb(${v},${v},${v})`;
    sctx.fillRect(x, 0, 1, 256);
    const rv = Math.max(40, Math.min(180, Math.floor(84 - wave * 0.6)));
    srCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    srCtx.fillRect(x, 0, 1, 256);
  }
  const satinNormal = heightToNormalTexture(sc, 2.8, 2, 1);
  const satinRough = new THREE.CanvasTexture(srC);
  satinRough.wrapS = THREE.RepeatWrapping;
  satinRough.wrapT = THREE.RepeatWrapping;
  satinRough.repeat.set(2, 1);

  // 5. PHOTOREALISTIC HUMAN SKIN (Micro pores + sweat droplets + organic capillary color variance + roughness)
  const [skAlbC, skAlbCtx] = makeCanvas(512, 512);
  const [skHgtC, skHgtCtx] = makeCanvas(512, 512);
  const [skRghC, skRghCtx] = makeCanvas(512, 512);

  skAlbCtx.fillStyle = '#f8f2ee';
  skAlbCtx.fillRect(0, 0, 512, 512);
  skHgtCtx.fillStyle = '#808080';
  skHgtCtx.fillRect(0, 0, 512, 512);
  skRghCtx.fillStyle = '#888888';
  skRghCtx.fillRect(0, 0, 512, 512);

  // Organic subsurface mottling (warm capillary tint patches)
  for (let i = 0; i < 65; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 18 + rand() * 44;
    const mg = skAlbCtx.createRadialGradient(x, y, 2, x, y, r);
    const warm = rand() > 0.45;
    mg.addColorStop(0, warm ? 'rgba(225,180,170,0.12)' : 'rgba(255,248,240,0.09)');
    mg.addColorStop(1, 'rgba(255,255,255,0)');
    skAlbCtx.fillStyle = mg;
    skAlbCtx.beginPath();
    skAlbCtx.arc(x, y, r, 0, Math.PI * 2);
    skAlbCtx.fill();
  }

  // Fine skin pore micro-relief
  for (let i = 0; i < 14000; i++) {
    const px = rand() * 512;
    const py = rand() * 512;
    const v = 104 + Math.floor(rand() * 46);
    skHgtCtx.fillStyle = `rgb(${v},${v},${v})`;
    skHgtCtx.fillRect(px, py, 1.8, 1.8);
    const rv = 95 + Math.floor(rand() * 58);
    skRghCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    skRghCtx.fillRect(px, py, 2.5, 2.5);
  }

  // Real glistening sweat beads & vertical sweat trails
  for (let i = 0; i < 28; i++) {
    const tx = rand() * 512;
    const ty = rand() * 340;
    const tlen = 28 + rand() * 90;
    skRghCtx.strokeStyle = 'rgba(30,30,30,0.65)';
    skRghCtx.lineWidth = 1.6 + rand() * 1.4;
    skRghCtx.beginPath();
    skRghCtx.moveTo(tx, ty);
    skRghCtx.lineTo(tx + (rand() - 0.5) * 6, ty + tlen);
    skRghCtx.stroke();
    skHgtCtx.strokeStyle = 'rgba(220,220,220,0.5)';
    skHgtCtx.lineWidth = 1.5;
    skHgtCtx.beginPath();
    skHgtCtx.moveTo(tx, ty);
    skHgtCtx.lineTo(tx + (rand() - 0.5) * 6, ty + tlen);
    skHgtCtx.stroke();
  }
  for (let i = 0; i < 140; i++) {
    const bx = rand() * 512;
    const by = rand() * 512;
    const br = 1.4 + rand() * 2.1;
    const bg = skHgtCtx.createRadialGradient(bx, by, 0.2, bx, by, br);
    bg.addColorStop(0, '#ffffff');
    bg.addColorStop(1, '#808080');
    skHgtCtx.fillStyle = bg;
    skHgtCtx.beginPath();
    skHgtCtx.arc(bx, by, br, 0, Math.PI * 2);
    skHgtCtx.fill();

    // Sweat bead itself is mirror-smooth
    skRghCtx.fillStyle = '#1a1a1a';
    skRghCtx.beginPath();
    skRghCtx.arc(bx, by, br * 1.15, 0, Math.PI * 2);
    skRghCtx.fill();
  }

  const skinMap = new THREE.CanvasTexture(skAlbC);
  skinMap.colorSpace = THREE.SRGBColorSpace;
  skinMap.wrapS = THREE.RepeatWrapping;
  skinMap.wrapT = THREE.RepeatWrapping;
  skinMap.repeat.set(2, 2);
  skinMap.anisotropy = maxAnisotropy;

  const skinNormal = heightToNormalTexture(skHgtC, 1.8, 3, 3);
  skinNormal.anisotropy = maxAnisotropy;

  const skinRough = new THREE.CanvasTexture(skRghC);
  skinRough.wrapS = THREE.RepeatWrapping;
  skinRough.wrapT = THREE.RepeatWrapping;
  skinRough.repeat.set(2, 2);

  // 6. SCULPTED ANATOMICAL TORSO DEFINITION MAP (abs, sternum, pectorals, serratus, obliques, vascularity)
  const [tc, tctx] = makeCanvas(512, 512);
  tctx.fillStyle = '#fcf6f2';
  tctx.fillRect(0, 0, 512, 512);

  // Sternum & Linea Alba centerline shadow
  const cl = tctx.createLinearGradient(236, 0, 276, 0);
  cl.addColorStop(0, 'rgba(255,255,255,0)');
  cl.addColorStop(0.5, 'rgba(72,48,38,0.46)');
  cl.addColorStop(1, 'rgba(255,255,255,0)');
  tctx.fillStyle = cl;
  tctx.fillRect(236, 40, 40, 450);

  // Lower pectoral shadow arcs
  [
    { x: 185, y: 175 },
    { x: 327, y: 175 },
  ].forEach((p, idx) => {
    const pg = tctx.createRadialGradient(p.x, p.y, 16, p.x, p.y + 8, 86);
    pg.addColorStop(0, 'rgba(255,250,245,0.22)');
    pg.addColorStop(0.75, 'rgba(65,42,32,0.34)');
    pg.addColorStop(1, 'rgba(255,255,255,0)');
    tctx.fillStyle = pg;
    tctx.beginPath();
    tctx.ellipse(p.x, p.y, 82, 54, idx === 0 ? 0.1 : -0.1, 0, Math.PI * 2);
    tctx.fill();
  });

  // Crisp 6-pack abdominal separations
  [238, 294, 352, 412].forEach((y) => {
    const ab = tctx.createLinearGradient(0, y - 10, 0, y + 10);
    ab.addColorStop(0, 'rgba(255,255,255,0)');
    ab.addColorStop(0.5, 'rgba(70,46,36,0.38)');
    ab.addColorStop(1, 'rgba(255,255,255,0)');
    tctx.fillStyle = ab;
    tctx.fillRect(172, y - 10, 168, 20);
  });

  // Serratus anterior rib muscle grooves
  for (let i = 0; i < 4; i++) {
    const ry = 216 + i * 32;
    [-1, 1].forEach((side) => {
      tctx.strokeStyle = 'rgba(70,48,38,0.26)';
      tctx.lineWidth = 7;
      tctx.beginPath();
      tctx.moveTo(256 + side * 124, ry - 8);
      tctx.lineTo(256 + side * 172, ry + 12);
      tctx.stroke();
    });
  }

  // Deep oblique flank shadows & athletic V-taper
  const leftOb = tctx.createLinearGradient(0, 0, 130, 0);
  leftOb.addColorStop(0, 'rgba(60,38,30,0.4)');
  leftOb.addColorStop(1, 'rgba(255,255,255,0)');
  tctx.fillStyle = leftOb;
  tctx.fillRect(0, 0, 130, 512);
  const rightOb = tctx.createLinearGradient(382, 0, 512, 0);
  rightOb.addColorStop(0, 'rgba(255,255,255,0)');
  rightOb.addColorStop(1, 'rgba(60,38,30,0.4)');
  tctx.fillStyle = rightOb;
  tctx.fillRect(382, 0, 130, 512);

  // Subtle back-spine & shoulder-blade shading around seam edges
  const torsoDetailMap = new THREE.CanvasTexture(tc);
  torsoDetailMap.colorSpace = THREE.SRGBColorSpace;
  torsoDetailMap.anisotropy = maxAnisotropy;

  // 7. REALISTIC FACIAL MICRO-DETAIL MAP (Subtle shading under eyes, cheeks, brow, chin warmth)
  const [fc, fctx] = makeCanvas(512, 512);
  fctx.fillStyle = '#fcf8f5';
  fctx.fillRect(0, 0, 512, 512);
  // Subtle forehead highlight
  const fh = fctx.createRadialGradient(256, 150, 12, 256, 150, 110);
  fh.addColorStop(0, 'rgba(255,250,245,0.28)');
  fh.addColorStop(1, 'rgba(255,255,255,0)');
  fctx.fillStyle = fh;
  fctx.fillRect(100, 40, 312, 200);
  // Eye socket ambient occlusion
  [214, 298].forEach((ex) => {
    const eg = fctx.createRadialGradient(ex, 224, 6, ex, 224, 38);
    eg.addColorStop(0, 'rgba(56,36,28,0.45)');
    eg.addColorStop(1, 'rgba(255,255,255,0)');
    fctx.fillStyle = eg;
    fctx.beginPath();
    fctx.ellipse(ex, 224, 36, 22, 0, 0, Math.PI * 2);
    fctx.fill();
  });
  // Slight athletic cheek warmth / fight flush
  [184, 328].forEach((cx) => {
    const cg = fctx.createRadialGradient(cx, 286, 8, cx, 286, 56);
    cg.addColorStop(0, 'rgba(204,108,98,0.24)');
    cg.addColorStop(1, 'rgba(255,255,255,0)');
    fctx.fillStyle = cg;
    fctx.beginPath();
    fctx.arc(cx, 286, 56, 0, Math.PI * 2);
    fctx.fill();
  });
  // Subtle stubble & jaw contour shadow
  const jg = fctx.createLinearGradient(0, 320, 0, 480);
  jg.addColorStop(0, 'rgba(255,255,255,0)');
  jg.addColorStop(0.65, 'rgba(62,48,42,0.16)');
  jg.addColorStop(1, 'rgba(42,30,24,0.28)');
  fctx.fillStyle = jg;
  fctx.fillRect(120, 320, 272, 160);

  const faceDetailMap = new THREE.CanvasTexture(fc);
  faceDetailMap.colorSpace = THREE.SRGBColorSpace;

  // 8. ATHLETIC COTTON HAND-WRAP TAPE (Spiral overlap ridges + subtle lint weave)
  const [wc, wctx] = makeCanvas(256, 256);
  const [whC, whCtx] = makeCanvas(256, 256);
  wctx.fillStyle = '#ece8df';
  wctx.fillRect(0, 0, 256, 256);
  whCtx.fillStyle = '#808080';
  whCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 26) {
    wctx.strokeStyle = 'rgba(130,122,110,0.48)';
    wctx.lineWidth = 3;
    wctx.beginPath();
    wctx.moveTo(0, y);
    wctx.lineTo(256, y + 18);
    wctx.stroke();
    whCtx.strokeStyle = '#383838';
    whCtx.lineWidth = 4;
    whCtx.beginPath();
    whCtx.moveTo(0, y);
    whCtx.lineTo(256, y + 18);
    whCtx.stroke();
  }
  const wrapMap = new THREE.CanvasTexture(wc);
  wrapMap.colorSpace = THREE.SRGBColorSpace;
  wrapMap.wrapS = THREE.RepeatWrapping;
  wrapMap.wrapT = THREE.RepeatWrapping;
  const wrapNormal = heightToNormalTexture(whC, 2.8, 1, 2);

  // 9. SOFT CONTACT SHADOW
  const [csc, csctx] = makeCanvas(256, 256);
  const csg = csctx.createRadialGradient(128, 128, 10, 128, 128, 122);
  csg.addColorStop(0, 'rgba(0,0,0,0.82)');
  csg.addColorStop(0.5, 'rgba(0,0,0,0.38)');
  csg.addColorStop(1, 'rgba(0,0,0,0)');
  csctx.fillStyle = csg;
  csctx.fillRect(0, 0, 256, 256);
  const contactShadow = new THREE.CanvasTexture(csc);

  // 10. BRAIDED RING ROPE NORMAL MAP
  const [ropc, ropctx] = makeCanvas(128, 128);
  ropctx.fillStyle = '#606060';
  ropctx.fillRect(0, 0, 128, 128);
  ropctx.strokeStyle = '#e8e8e8';
  ropctx.lineWidth = 7;
  for (let i = -128; i < 256; i += 16) {
    ropctx.beginPath();
    ropctx.moveTo(i, 0);
    ropctx.lineTo(i + 128, 128);
    ropctx.stroke();
  }
  const ropeBraidNormal = heightToNormalTexture(ropc, 3.0, 20, 1);

  // 11. ARENA BOWL LED RIBBON BANNER
  const [ledc, ledctx] = makeCanvas(1024, 64);
  ledctx.fillStyle = '#090d16';
  ledctx.fillRect(0, 0, 1024, 64);
  ledctx.fillStyle = '#c82333';
  ledctx.fillRect(0, 0, 1024, 6);
  ledctx.fillStyle = '#d8b566';
  ledctx.fillRect(0, 58, 1024, 6);
  ledctx.font = '700 28px "Barlow Condensed", sans-serif';
  ledctx.textBaseline = 'middle';
  ledctx.textAlign = 'center';
  ['RINGSIDE CHAMPIONSHIP', '★ LIVE PPV ★', 'WORLD TITLE BOUT', '★ MAIN EVENT ★'].forEach(
    (label, idx) => {
      ledctx.fillStyle = idx % 2 === 0 ? '#f0e2be' : '#588cf2';
      ledctx.fillText(label, 128 + idx * 256, 33);
    },
  );
  const ledBannerMap = new THREE.CanvasTexture(ledc);
  ledBannerMap.colorSpace = THREE.SRGBColorSpace;
  ledBannerMap.wrapS = THREE.RepeatWrapping;
  ledBannerMap.wrapT = THREE.ClampToEdgeWrapping;
  ledBannerMap.repeat.set(3, 1);

  // 12. SOFT OPTICAL CAMERA / SPOTLIGHT BOKEH SPRITE
  const [flc, flctx] = makeCanvas(128, 128);
  const flg = flctx.createRadialGradient(64, 64, 1, 64, 64, 62);
  flg.addColorStop(0, 'rgba(255,252,240,1)');
  flg.addColorStop(0.22, 'rgba(255,234,188,0.68)');
  flg.addColorStop(0.55, 'rgba(130,175,255,0.16)');
  flg.addColorStop(1, 'rgba(0,0,0,0)');
  flctx.fillStyle = flg;
  flctx.fillRect(0, 0, 128, 128);
  const flareSprite = new THREE.CanvasTexture(flc);
  flareSprite.colorSpace = THREE.SRGBColorSpace;

  return {
    ringCanvasMap,
    ringCanvasNormal,
    ringCanvasRough,
    ringCanvasAo,
    ringApronMap,
    gloveLeatherMap,
    gloveLeatherNormal,
    gloveLeatherRough,
    satinNormal,
    satinRough,
    skinMap,
    skinNormal,
    skinRough,
    torsoDetailMap,
    faceDetailMap,
    wrapMap,
    wrapNormal,
    contactShadow,
    ropeBraidNormal,
    ledBannerMap,
    flareSprite,
    dispose: () => {
      ringCanvasMap.dispose();
      ringCanvasNormal.dispose();
      ringCanvasRough.dispose();
      ringCanvasAo.dispose();
      ringApronMap.dispose();
      gloveLeatherMap.dispose();
      gloveLeatherNormal.dispose();
      gloveLeatherRough.dispose();
      satinNormal.dispose();
      satinRough.dispose();
      skinMap.dispose();
      skinNormal.dispose();
      skinRough.dispose();
      torsoDetailMap.dispose();
      faceDetailMap.dispose();
      wrapMap.dispose();
      wrapNormal.dispose();
      contactShadow.dispose();
      ropeBraidNormal.dispose();
      ledBannerMap.dispose();
      flareSprite.dispose();
    },
  };
}

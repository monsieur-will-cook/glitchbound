import * as THREE from 'three';

export interface ProceduralTextureSet {
  panelColorA: THREE.CanvasTexture;
  panelColorB: THREE.CanvasTexture;
  panelTopDeckA: THREE.CanvasTexture;
  panelTopDeckB: THREE.CanvasTexture;
  panelNormal: THREE.CanvasTexture;
  panelBump: THREE.CanvasTexture;
  panelRoughness: THREE.CanvasTexture;
  cityWindowMapA: THREE.CanvasTexture;
  cityWindowMapB: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  moonGlowMap: THREE.CanvasTexture;
  moonSurfaceMap: THREE.CanvasTexture;
  softGlowDot: THREE.CanvasTexture;
  horizonMistMap: THREE.CanvasTexture;
  lightShaftMap: THREE.CanvasTexture;
  hazardChevronMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function pseudoNoise(x: number, y: number, seed = 1): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Brutalist industrial ribbed concrete / gunmetal armor plating with recessed conduits,
 * weathered rain streaks, micro-rivets, and subtle emissive seam accents.
 */
function createPanelDiffuse(base: string, seam: string, accent: string, ribTint: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 512);

  // Colossal architectural monolith plates (2x2 large slabs — avoids brick repetition!)
  const plateGrad = ctx.createLinearGradient(0, 0, 0, 512);
  plateGrad.addColorStop(0, 'rgba(185, 215, 248, 0.06)');
  plateGrad.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
  plateGrad.addColorStop(1, 'rgba(0, 3, 10, 0.22)');
  ctx.fillStyle = plateGrad;
  ctx.fillRect(0, 0, 512, 512);

  for (let py = 0; py < 2; py++) {
    for (let px = 0; px < 2; px++) {
      const n = pseudoNoise(px * 31 + 7, py * 17 + 3, 11);
      ctx.fillStyle = n > 0.5 ? 'rgba(195, 224, 255, 0.032)' : 'rgba(0, 2, 8, 0.09)';
      ctx.fillRect(px * 256 + 2, py * 256 + 2, 252, 252);
    }
  }

  // Subtle vertical steel ribbing / architectural fluting
  ctx.fillStyle = ribTint;
  for (let x = 0; x < 512; x += 64) {
    ctx.fillRect(x, 0, 2, 512);
  }

  // Fine brushed slate grain
  for (let i = 0; i < 4600; i++) {
    const x = (i * 97) % 512;
    const y = (i * 193) % 512;
    const v = pseudoNoise(x, y, 5);
    ctx.fillStyle = v > 0.5 ? 'rgba(210, 232, 255, 0.025)' : 'rgba(0, 2, 6, 0.045)';
    ctx.fillRect(x, y, 3, 1);
  }

  // Weathered vertical rain-streak patina
  for (let i = 0; i < 64; i++) {
    const sx = Math.floor(pseudoNoise(i, 7, 19) * 512);
    const sy = Math.floor(pseudoNoise(i, 13, 23) * 260);
    const sh = 110 + Math.floor(pseudoNoise(i, 3, 31) * 220);
    const grad = ctx.createLinearGradient(0, sy, 0, sy + sh);
    grad.addColorStop(0, 'rgba(180, 215, 245, 0.075)');
    grad.addColorStop(1, 'rgba(180, 215, 245, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(sx, sy, 1 + (i % 2), sh);
  }

  // Clean monumental expansion joints (hairline + faint rim highlight)
  ctx.strokeStyle = seam;
  ctx.lineWidth = 3;
  for (const p of [0, 256, 512]) {
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(210, 235, 255, 0.075)';
  ctx.lineWidth = 1;
  for (const p of [2, 258]) {
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }

  // Subtle horizontal structural maintenance seam
  ctx.strokeStyle = 'rgba(2, 6, 12, 0.45)';
  ctx.lineWidth = 1.5;
  for (const y of [128, 384]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  // Minimal Brutalist concrete tie-rod holes (4 per monolith slab)
  for (let py = 0; py < 2; py++) {
    for (let px = 0; px < 2; px++) {
      const bx = px * 256;
      const by = py * 256;
      const pts = [
        [bx + 26, by + 26],
        [bx + 230, by + 26],
        [bx + 26, by + 230],
        [bx + 230, by + 230],
      ];
      for (const [rx, ry] of pts) {
        ctx.fillStyle = 'rgba(2, 5, 10, 0.55)';
        ctx.fillRect(rx, ry, 3, 3);
      }
    }
  }

  // Faint embedded fiber-optic conduit trace lines
  ctx.fillStyle = accent;
  ctx.globalAlpha = 0.34;
  ctx.fillRect(24, 252, 168, 2);
  ctx.fillRect(306, 508, 120, 2);
  ctx.fillRect(0, 124, 86, 1.5);
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createTopDeckTexture(base: string, lineColor: string, grit: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle diagonal steel diamond-plate / wet concrete grating
  for (let i = 0; i < 2000; i++) {
    const x = (i * 53) % 256;
    const y = (i * 127) % 256;
    const n = pseudoNoise(x, y, 42);
    ctx.fillStyle = n > 0.5 ? grit : 'rgba(2, 5, 10, 0.15)';
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.strokeStyle = 'rgba(3, 6, 12, 0.72)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  // Wet metallic specular sheen grooves
  ctx.strokeStyle = lineColor;
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.24;
  for (let i = 16; i < 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createPanelBump(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#8c8c8c';
  ctx.fillRect(0, 0, 512, 512);

  // Fine formwork grooves
  ctx.fillStyle = '#787878';
  for (let x = 0; x < 512; x += 32) {
    ctx.fillRect(x, 0, 4, 512);
  }

  for (let i = 0; i < 3200; i++) {
    const x = (i * 73) % 512;
    const y = (i * 151) % 512;
    const v = 132 + ((i * 23) % 24);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 4;
  for (const p of [0, 256, 512]) {
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
  }
  ctx.lineWidth = 2;
  for (const y of [128, 384]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  ctx.fillStyle = '#9a9a9a';
  for (let py = 0; py < 2; py++) {
    for (let px = 0; px < 2; px++) {
      ctx.fillRect(px * 256 + 14, py * 256 + 14, 228, 228);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createNormalFromBump(bumpTex: THREE.CanvasTexture, strength = 2.8): THREE.CanvasTexture {
  const src = bumpTex.image as HTMLCanvasElement;
  const w = src.width;
  const h = src.height;
  const srcData = src.getContext('2d')!.getImageData(0, 0, w, h).data;

  const [c, ctx] = makeCanvas(w, h);
  const out = ctx.createImageData(w, h);
  const dst = out.data;

  const sample = (x: number, y: number) => {
    const wx = (x + w) % w;
    const wy = (y + h) % h;
    return srcData[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      const dz = 1;
      const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      const idx = (y * w + x) * 4;
      dst[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createPanelRoughness(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#c4c4c4';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#ececec';
  ctx.lineWidth = 3;
  for (const p of [0, 128, 256]) {
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(256, p);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 256);
    ctx.stroke();
  }
  for (let py = 0; py < 2; py++) {
    for (let px = 0; px < 2; px++) {
      ctx.fillStyle = '#8e8e8e';
      ctx.fillRect(px * 128 + 6, py * 128 + 6, 116, 116);
    }
  }
  for (let i = 0; i < 20; i++) {
    const px = pseudoNoise(i, 2, 71) * 256;
    const py = pseudoNoise(i, 9, 89) * 256;
    const r = 20 + pseudoNoise(i, 4, 97) * 26;
    const g = ctx.createRadialGradient(px, py, 2, px, py, r);
    g.addColorStop(0, 'rgba(115, 115, 115, 0.2)');
    g.addColorStop(1, 'rgba(165, 165, 165, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - r, py - r, r * 2, r * 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Megastructure facade windows — dramatic cyan/ice in ECHO, fractured crimson/amber in NULL */
function createCityWindowTexture(isNull: boolean): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = isNull ? '#0f0308' : '#030812';
  ctx.fillRect(0, 0, 256, 512);

  // Monumental vertical structural ribs & horizontal skybridge bands
  ctx.fillStyle = isNull ? 'rgba(65, 12, 24, 0.45)' : 'rgba(12, 28, 52, 0.5)';
  for (let x = 0; x < 256; x += 64) ctx.fillRect(x, 0, 6, 512);
  for (let y = 0; y < 512; y += 28) ctx.fillRect(0, y, 256, 3);

  // Glowing horizontal architectural service strips
  for (let y = 26; y < 500; y += 84) {
    ctx.fillStyle = isNull ? 'rgba(244, 63, 94, 0.32)' : 'rgba(56, 189, 248, 0.26)';
    ctx.fillRect(6, y, 244, 2);
  }

  for (let y = 10; y < 502; y += 14) {
    const bandLit = pseudoNoise(y, 1, isNull ? 31 : 7) > 0.38;
    if (!bandLit) continue;
    for (let x = 10; x < 246; x += 16) {
      const frac = pseudoNoise(x, y, isNull ? 41 : 17);
      if (frac > 0.74) {
        if (isNull) {
          ctx.fillStyle = frac > 0.9 ? 'rgba(251, 113, 133, 0.92)' : frac > 0.82 ? 'rgba(244, 63, 94, 0.55)' : 'rgba(245, 158, 11, 0.48)';
        } else {
          ctx.fillStyle = frac > 0.92 ? 'rgba(125, 211, 252, 0.95)' : frac > 0.82 ? 'rgba(56, 189, 248, 0.48)' : 'rgba(226, 238, 255, 0.34)';
        }
        ctx.fillRect(x, y, frac > 0.88 ? 10 : 6, 4);
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  g.addColorStop(0, 'rgba(1, 3, 8, 0.9)');
  g.addColorStop(0.45, 'rgba(1, 3, 8, 0.5)');
  g.addColorStop(0.8, 'rgba(1, 3, 8, 0.14)');
  g.addColorStop(1, 'rgba(1, 3, 8, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function createMoonGlowTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 126);
  g.addColorStop(0, 'rgba(240, 248, 255, 0.94)');
  g.addColorStop(0.24, 'rgba(147, 214, 255, 0.5)');
  g.addColorStop(0.5, 'rgba(56, 189, 248, 0.18)');
  g.addColorStop(0.75, 'rgba(29, 78, 216, 0.05)');
  g.addColorStop(1, 'rgba(10, 20, 40, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMoonSurfaceTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);
  ctx.save();
  ctx.beginPath();
  ctx.arc(128, 128, 122, 0, Math.PI * 2);
  ctx.clip();

  const base = ctx.createRadialGradient(104, 96, 18, 128, 128, 126);
  base.addColorStop(0, '#f8fbff');
  base.addColorStop(0.62, '#d5e4f5');
  base.addColorStop(0.88, '#95aecb');
  base.addColorStop(1, '#4c6584');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);

  const maria = [
    [98, 92, 42, 0.2],
    [146, 112, 34, 0.17],
    [118, 152, 28, 0.15],
    [82, 134, 24, 0.12],
    [164, 80, 22, 0.14],
  ];
  for (const [mx, my, mr, alpha] of maria) {
    const g = ctx.createRadialGradient(mx, my, 4, mx, my, mr);
    g.addColorStop(0, `rgba(68, 90, 122, ${alpha})`);
    g.addColorStop(1, 'rgba(68, 90, 122, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 42; i++) {
    const ang = pseudoNoise(i, 1, 55) * Math.PI * 2;
    const rad = Math.sqrt(pseudoNoise(i, 3, 66)) * 108;
    const cx = 128 + Math.cos(ang) * rad;
    const cy = 128 + Math.sin(ang) * rad;
    const cr = 2 + pseudoNoise(i, 7, 77) * 9;
    ctx.fillStyle = 'rgba(78, 98, 128, 0.18)';
    ctx.beginPath();
    ctx.arc(cx, cy, cr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(cx - 0.8, cy - 0.8, cr, 0.3, Math.PI * 1.2);
    ctx.stroke();
  }
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftGlowDot(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  g.addColorStop(0, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.28, 'rgba(220, 238, 255, 0.72)');
  g.addColorStop(0.6, 'rgba(130, 195, 255, 0.18)');
  g.addColorStop(1, 'rgba(100, 170, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHorizonMistTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 256);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, 'rgba(14, 34, 62, 0)');
  g.addColorStop(0.45, 'rgba(22, 54, 92, 0.36)');
  g.addColorStop(0.76, 'rgba(10, 24, 46, 0.65)');
  g.addColorStop(1, 'rgba(3, 8, 16, 0.96)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft tapered diagonal volumetric god-ray light shaft texture */
function createLightShaftTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 256);
  const gradX = ctx.createLinearGradient(0, 0, 128, 0);
  gradX.addColorStop(0, 'rgba(255, 255, 255, 0)');
  gradX.addColorStop(0.32, 'rgba(255, 255, 255, 0.16)');
  gradX.addColorStop(0.5, 'rgba(255, 255, 255, 0.34)');
  gradX.addColorStop(0.68, 'rgba(255, 255, 255, 0.16)');
  gradX.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = gradX;
  ctx.fillRect(0, 0, 128, 256);

  ctx.globalCompositeOperation = 'destination-in';
  const gradY = ctx.createLinearGradient(0, 0, 0, 256);
  gradY.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
  gradY.addColorStop(0.5, 'rgba(255, 255, 255, 0.45)');
  gradY.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = gradY;
  ctx.fillRect(0, 0, 128, 256);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Industrial warning chevron strip for crumbling / unstable platforms */
function createHazardChevronTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 32);
  ctx.fillStyle = '#0d141d';
  ctx.fillRect(0, 0, 256, 32);
  ctx.fillStyle = '#f59e0b';
  for (let x = -32; x < 288; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 32);
    ctx.lineTo(x + 14, 0);
    ctx.lineTo(x + 28, 0);
    ctx.lineTo(x + 14, 32);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const panelColorA = createPanelDiffuse('#122030', '#060b14', '#38bdf8', 'rgba(4, 10, 18, 0.25)');
  const panelColorB = createPanelDiffuse('#260c18', '#11030a', '#f43f5e', 'rgba(18, 3, 8, 0.3)');
  const panelTopDeckA = createTopDeckTexture('#182a3f', '#7dd3fc', 'rgba(195, 226, 255, 0.09)');
  const panelTopDeckB = createTopDeckTexture('#2f1220', '#fb7185', 'rgba(255, 160, 185, 0.09)');
  const panelBump = createPanelBump();
  const panelNormal = createNormalFromBump(panelBump, 2.9);
  const panelRoughness = createPanelRoughness();
  const cityWindowMapA = createCityWindowTexture(false);
  const cityWindowMapB = createCityWindowTexture(true);
  const contactShadowMap = createContactShadowTexture();
  const moonGlowMap = createMoonGlowTexture();
  const moonSurfaceMap = createMoonSurfaceTexture();
  const softGlowDot = createSoftGlowDot();
  const horizonMistMap = createHorizonMistTexture();
  const lightShaftMap = createLightShaftTexture();
  const hazardChevronMap = createHazardChevronTexture();

  const aniso = Math.max(1, Math.min(8, maxAnisotropy));
  for (const t of [
    panelColorA,
    panelColorB,
    panelTopDeckA,
    panelTopDeckB,
    panelBump,
    panelNormal,
    panelRoughness,
    cityWindowMapA,
    cityWindowMapB,
    hazardChevronMap,
  ]) {
    t.anisotropy = aniso;
  }

  return {
    panelColorA,
    panelColorB,
    panelTopDeckA,
    panelTopDeckB,
    panelNormal,
    panelBump,
    panelRoughness,
    cityWindowMapA,
    cityWindowMapB,
    contactShadowMap,
    moonGlowMap,
    moonSurfaceMap,
    softGlowDot,
    horizonMistMap,
    lightShaftMap,
    hazardChevronMap,
    dispose: () => {
      panelColorA.dispose();
      panelColorB.dispose();
      panelTopDeckA.dispose();
      panelTopDeckB.dispose();
      panelNormal.dispose();
      panelBump.dispose();
      panelRoughness.dispose();
      cityWindowMapA.dispose();
      cityWindowMapB.dispose();
      contactShadowMap.dispose();
      moonGlowMap.dispose();
      moonSurfaceMap.dispose();
      softGlowDot.dispose();
      horizonMistMap.dispose();
      lightShaftMap.dispose();
      hazardChevronMap.dispose();
    },
  };
}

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
  cityCurtainMapA: THREE.CanvasTexture;
  cityCurtainMapB: THREE.CanvasTexture;
  skyGradientMapA: THREE.CanvasTexture;
  skyGradientMapB: THREE.CanvasTexture;
  terminalScreenMap: THREE.CanvasTexture;
  cloudWispMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  moonGlowMap: THREE.CanvasTexture;
  moonSurfaceMap: THREE.CanvasTexture;
  softGlowDot: THREE.CanvasTexture;
  horizonMistMap: THREE.CanvasTexture;
  lightShaftMap: THREE.CanvasTexture;
  hazardChevronMap: THREE.CanvasTexture;
  splashRingMap: THREE.CanvasTexture;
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
 * Weathered brutalist megastructure concrete & gunmetal armor plating.
 * Asymmetric slab layout with vertical rain streaks, recessed vents, micro-wear,
 * and restrained fiber-optic seams so large platforms avoid repetitive tile grids.
 */
function createPanelDiffuse(base: string, seam: string, accent: string, isNull: boolean): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 512);

  // Broad vertical ambient darkening from top deck overhang to underside
  const vGrad = ctx.createLinearGradient(0, 0, 0, 512);
  vGrad.addColorStop(0, isNull ? 'rgba(255, 180, 195, 0.08)' : 'rgba(170, 215, 255, 0.08)');
  vGrad.addColorStop(0.28, 'rgba(0, 0, 0, 0)');
  vGrad.addColorStop(1, 'rgba(0, 2, 8, 0.38)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Asymmetric interlocking structural plate zones (breaks repetitive checkerboard look)
  const plates: Array<[number, number, number, number, number]> = [
    [0, 0, 320, 180, 0.05],
    [320, 0, 192, 180, -0.08],
    [0, 180, 160, 210, -0.07],
    [160, 180, 240, 210, 0.04],
    [400, 180, 112, 210, -0.04],
    [0, 390, 260, 122, 0.03],
    [260, 390, 252, 122, -0.09],
  ];
  for (const [px, py, pw, ph, shade] of plates) {
    ctx.fillStyle =
      shade > 0
        ? `rgba(180, 216, 250, ${shade})`
        : `rgba(0, 2, 7, ${Math.abs(shade)})`;
    ctx.fillRect(px + 2, py + 2, pw - 4, ph - 4);
  }

  // Subtle horizontal concrete formwork bands
  for (let y = 0; y < 512; y += 32) {
    ctx.fillStyle = y % 64 === 0 ? 'rgba(0, 2, 6, 0.14)' : 'rgba(190, 220, 255, 0.018)';
    ctx.fillRect(0, y, 512, 2);
  }

  // Fine brushed mineral grain
  for (let i = 0; i < 6200; i++) {
    const x = (i * 97 + (i % 13) * 7) % 512;
    const y = (i * 193) % 512;
    const v = pseudoNoise(x, y, 5);
    ctx.fillStyle = v > 0.52 ? 'rgba(205, 228, 255, 0.024)' : 'rgba(0, 2, 6, 0.05)';
    ctx.fillRect(x, y, v > 0.78 ? 5 : 2, 1);
  }

  // Rain-streak weathering & rust/salt drip trails beneath seams
  for (let i = 0; i < 88; i++) {
    const sx = Math.floor(pseudoNoise(i, 7, 19) * 512);
    const sy = i % 3 === 0 ? 0 : i % 3 === 1 ? 180 : 390;
    const sh = 65 + Math.floor(pseudoNoise(i, 3, 31) * 190);
    const w = 1 + Math.floor(pseudoNoise(i, 11, 41) * 3);
    const grad = ctx.createLinearGradient(0, sy, 0, sy + sh);
    if (i % 9 === 0) {
      grad.addColorStop(0, isNull ? 'rgba(120, 24, 38, 0.18)' : 'rgba(82, 62, 46, 0.14)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else {
      grad.addColorStop(0, 'rgba(170, 212, 248, 0.085)');
      grad.addColorStop(1, 'rgba(170, 212, 248, 0)');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(sx, sy, w, sh);
  }

  // Hairline recessed panel joints + subtle specular upper bevel lip
  ctx.strokeStyle = seam;
  ctx.lineWidth = 3;
  for (const [px, py, pw, ph] of plates) {
    ctx.strokeRect(px, py, pw, ph);
  }
  ctx.strokeStyle = isNull ? 'rgba(255, 165, 190, 0.09)' : 'rgba(195, 232, 255, 0.09)';
  ctx.lineWidth = 1;
  for (const [px, py, pw] of plates) {
    ctx.beginPath();
    ctx.moveTo(px + 3, py + 3);
    ctx.lineTo(px + pw - 3, py + 3);
    ctx.stroke();
  }

  // Recessed industrial ventilation louver grille on lower plate
  ctx.fillStyle = 'rgba(2, 5, 10, 0.65)';
  ctx.fillRect(184, 290, 112, 64);
  ctx.fillStyle = 'rgba(180, 215, 245, 0.07)';
  for (let ly = 296; ly < 350; ly += 8) {
    ctx.fillRect(190, ly, 100, 2);
  }
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.72)';
  ctx.lineWidth = 2;
  ctx.strokeRect(184, 290, 112, 64);

  // Corner anchor bolts / concrete tie-rod pits
  for (const [px, py, pw, ph] of plates) {
    const pts = [
      [px + 14, py + 14],
      [px + pw - 16, py + 14],
      [px + 14, py + ph - 16],
      [px + pw - 16, py + ph - 16],
    ];
    for (const [rx, ry] of pts) {
      ctx.fillStyle = 'rgba(1, 3, 8, 0.72)';
      ctx.fillRect(rx, ry, 4, 4);
      ctx.fillStyle = 'rgba(190, 224, 255, 0.09)';
      ctx.fillRect(rx, ry + 4, 4, 1);
    }
  }

  // Faint embedded service stencil & thin fiber-optic conduit trace
  ctx.fillStyle = accent;
  ctx.globalAlpha = 0.3;
  ctx.fillRect(18, 176, 116, 2);
  ctx.fillRect(352, 386, 98, 2);
  ctx.fillRect(18, 396, 16, 4);
  ctx.fillRect(38, 396, 6, 4);
  ctx.globalAlpha = 1;

  // Scuffed edge wear specks along top border
  for (let i = 0; i < 48; i++) {
    const wx = Math.floor(pseudoNoise(i, 19, 63) * 512);
    const ww = 4 + Math.floor(pseudoNoise(i, 29, 77) * 14);
    ctx.fillStyle = isNull ? 'rgba(255, 195, 208, 0.08)' : 'rgba(190, 226, 255, 0.1)';
    ctx.fillRect(wx, 1, ww, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Rain-slicked dark steel walkway deck — reads dark and crisp against the bright rim light
 * with realistic subtle wet sheen variation instead of flat blown-out gray.
 */
function createTopDeckTexture(base: string, sheenColor: string, grit: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);

  // Directional brushed deck grain
  for (let i = 0; i < 2400; i++) {
    const x = (i * 53) % 256;
    const y = (i * 127) % 256;
    const n = pseudoNoise(x, y, 42);
    ctx.fillStyle = n > 0.5 ? grit : 'rgba(2, 4, 9, 0.2)';
    ctx.fillRect(x, y, n > 0.72 ? 6 : 2, 1);
  }

  // Wet puddle reflectance patches
  for (let i = 0; i < 8; i++) {
    const px = pseudoNoise(i, 12, 101) * 256;
    const py = pseudoNoise(i, 31, 107) * 256;
    const rx = 28 + pseudoNoise(i, 7, 113) * 44;
    const g = ctx.createRadialGradient(px, py, 2, px, py, rx);
    g.addColorStop(0, 'rgba(140, 195, 240, 0.12)');
    g.addColorStop(1, 'rgba(140, 195, 240, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - rx, py - rx, rx * 2, rx * 2);
  }

  // Industrial walkway grating seams
  ctx.strokeStyle = 'rgba(2, 5, 10, 0.78)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, 128);
  ctx.lineTo(256, 128);
  ctx.stroke();

  // Subtle metallic highlight rails
  ctx.strokeStyle = sheenColor;
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.22;
  for (const y of [14, 142, 240]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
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
  ctx.fillStyle = '#8b8b8b';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle formwork ribs
  ctx.fillStyle = '#7e7e7e';
  for (let y = 0; y < 512; y += 32) {
    ctx.fillRect(0, y, 512, 3);
  }

  // Fine stone/metal pitting
  for (let i = 0; i < 3800; i++) {
    const x = (i * 73) % 512;
    const y = (i * 151) % 512;
    const v = 128 + ((i * 29) % 30);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 2, 2);
  }

  const plates: Array<[number, number, number, number]> = [
    [0, 0, 320, 180],
    [320, 0, 192, 180],
    [0, 180, 160, 210],
    [160, 180, 240, 210],
    [400, 180, 112, 210],
    [0, 390, 260, 122],
    [260, 390, 252, 122],
  ];
  ctx.strokeStyle = '#1e1e1e';
  ctx.lineWidth = 4;
  for (const [px, py, pw, ph] of plates) {
    ctx.fillStyle = '#9b9b9b';
    ctx.fillRect(px + 8, py + 8, pw - 16, ph - 16);
    ctx.strokeRect(px, py, pw, ph);
  }

  // Recessed vent grooves
  ctx.fillStyle = '#383838';
  ctx.fillRect(184, 290, 112, 64);
  ctx.fillStyle = '#949494';
  for (let ly = 296; ly < 350; ly += 8) {
    ctx.fillRect(190, ly, 100, 3);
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
  // Rough matte concrete seams with smoother wet rain-streaked metal plates
  ctx.fillStyle = '#bcbcbc';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#848484';
  ctx.fillRect(4, 4, 156, 86);
  ctx.fillRect(164, 4, 88, 86);
  ctx.fillRect(84, 94, 114, 98);
  ctx.fillRect(4, 198, 124, 54);
  ctx.fillRect(132, 198, 120, 54);

  // Glossy rain drip streaks (lower roughness value = sharper moonlight sheen!)
  for (let i = 0; i < 34; i++) {
    const sx = pseudoNoise(i, 4, 71) * 256;
    const sy = pseudoNoise(i, 11, 89) * 140;
    const sh = 60 + pseudoNoise(i, 6, 97) * 110;
    const g = ctx.createLinearGradient(0, sy, 0, sy + sh);
    g.addColorStop(0, 'rgba(55, 55, 55, 0.45)');
    g.addColorStop(1, 'rgba(130, 130, 130, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx, sy, 2 + (i % 3), sh);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Abandoned megastructure facade (brutalist concrete ribs, sparse lit office pockets,
 * dead blackened stories, and fine architectural service bands).
 */
function createCityWindowTexture(isNull: boolean, curtainVariant: boolean): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = isNull ? '#0e0409' : '#050b16';
  ctx.fillRect(0, 0, 256, 512);

  // Monumental vertical structural pilasters / curtain-wall mullions
  ctx.fillStyle = isNull ? 'rgba(42, 10, 20, 0.65)' : 'rgba(14, 28, 50, 0.68)';
  const colStep = curtainVariant ? 32 : 64;
  const colW = curtainVariant ? 4 : 10;
  for (let x = 0; x < 256; x += colStep) {
    ctx.fillRect(x, 0, colW, 512);
  }

  // Deep mechanical floor blackout bands (creates authentic architectural scale!)
  const mechFloors = curtainVariant ? [112, 272, 416] : [84, 224, 364];
  for (const my of mechFloors) {
    ctx.fillStyle = isNull ? '#070104' : '#02060c';
    ctx.fillRect(0, my, 256, 22);
    // Faint louver vents
    ctx.fillStyle = isNull ? 'rgba(130, 32, 52, 0.24)' : 'rgba(56, 118, 178, 0.2)';
    for (let vx = 8; vx < 248; vx += 16) {
      ctx.fillRect(vx, my + 6, 10, 10);
    }
    // Thin illuminated cornice strip
    ctx.fillStyle = isNull ? 'rgba(244, 63, 94, 0.42)' : 'rgba(56, 189, 248, 0.32)';
    ctx.fillRect(4, my + 2, 248, 1.5);
  }

  // Sparse abandoned interior light clusters (mostly dark, occasional icy cyan / warm amber / crimson)
  for (let y = 10; y < 502; y += curtainVariant ? 10 : 16) {
    if (mechFloors.some((m) => y >= m - 4 && y <= m + 26)) continue;
    const bandChance = pseudoNoise(y, curtainVariant ? 3 : 1, isNull ? 31 : 7);
    if (bandChance < 0.46) continue;

    // Occasionally illuminate a full slim architectural office bay
    if (bandChance > 0.9 && !curtainVariant) {
      const bayX = 12 + Math.floor(pseudoNoise(y, 9, 13) * 3) * 64;
      ctx.fillStyle = isNull ? 'rgba(244, 63, 94, 0.55)' : 'rgba(125, 211, 252, 0.42)';
      ctx.fillRect(bayX, y, 42, 4);
      continue;
    }

    const xStep = curtainVariant ? 12 : 20;
    for (let x = 8; x < 246; x += xStep) {
      const frac = pseudoNoise(x, y, isNull ? 41 : 17);
      if (frac > 0.8) {
        if (isNull) {
          ctx.fillStyle =
            frac > 0.94
              ? 'rgba(255, 118, 146, 0.9)'
              : frac > 0.87
                ? 'rgba(244, 63, 94, 0.5)'
                : 'rgba(245, 158, 11, 0.36)';
        } else {
          ctx.fillStyle =
            frac > 0.95
              ? 'rgba(186, 230, 253, 0.92)'
              : frac > 0.88
                ? 'rgba(56, 189, 248, 0.5)'
                : frac > 0.84
                  ? 'rgba(251, 191, 36, 0.32)'
                  : 'rgba(180, 210, 240, 0.25)';
        }
        ctx.fillRect(x, y, curtainVariant ? 6 : 11, curtainVariant ? 3 : 4);
      }
    }
  }

  // Vertical rain shading & soft ambient darkening toward street canyon bottom
  const bottomFade = ctx.createLinearGradient(0, 240, 0, 512);
  bottomFade.addColorStop(0, 'rgba(0, 0, 0, 0)');
  bottomFade.addColorStop(1, isNull ? 'rgba(12, 2, 6, 0.82)' : 'rgba(3, 8, 18, 0.82)');
  ctx.fillStyle = bottomFade;
  ctx.fillRect(0, 240, 256, 272);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Atmospheric night sky gradient backdrop (deep void zenith -> cold blue-indigo horizon haze) */
function createSkyGradientTexture(isNull: boolean): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 512);
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  if (isNull) {
    g.addColorStop(0, '#090106');
    g.addColorStop(0.32, '#18040d');
    g.addColorStop(0.62, '#310a1a');
    g.addColorStop(0.84, '#4c1125');
    g.addColorStop(1, '#140308');
  } else {
    g.addColorStop(0, '#02060f');
    g.addColorStop(0.34, '#051022');
    g.addColorStop(0.64, '#0c213e');
    g.addColorStop(0.85, '#123154');
    g.addColorStop(1, '#040a14');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft horizontal nocturnal cloud wisp drifting across the moonlight */
function createCloudWispTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 96);
  const puffs = [
    [60, 48, 56, 0.2],
    [118, 44, 68, 0.26],
    [172, 50, 58, 0.18],
    [140, 58, 48, 0.16],
  ];
  for (const [px, py, r, a] of puffs) {
    const g = ctx.createRadialGradient(px, py, 6, px, py, r);
    g.addColorStop(0, `rgba(165, 205, 245, ${a})`);
    g.addColorStop(0.55, `rgba(92, 140, 195, ${a * 0.45})`);
    g.addColorStop(1, 'rgba(30, 56, 92, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 96);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural terminal monitor UI with faint cyan grid, waveform & telemetry bars */
function createTerminalScreenTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 96);
  ctx.fillStyle = '#051526';
  ctx.fillRect(0, 0, 128, 96);

  // Subtle scanlines
  ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
  for (let y = 0; y < 96; y += 4) {
    ctx.fillRect(0, y, 128, 1);
  }

  // Border frame
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 120, 88);

  // Signal header bar & diagnostic blocks
  ctx.fillStyle = '#7dd3fc';
  ctx.fillRect(14, 14, 62, 6);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(92, 14, 20, 6);

  // Waveform line
  ctx.strokeStyle = '#67e8f9';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(14, 46);
  ctx.lineTo(28, 46);
  ctx.lineTo(36, 30);
  ctx.lineTo(44, 58);
  ctx.lineTo(54, 40);
  ctx.lineTo(66, 46);
  ctx.lineTo(114, 46);
  ctx.stroke();

  // Telemetry text bars
  ctx.fillStyle = 'rgba(125, 211, 252, 0.72)';
  ctx.fillRect(14, 64, 44, 4);
  ctx.fillRect(14, 73, 76, 4);
  ctx.fillRect(66, 64, 24, 4);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Crisp expanding raindrop splash ring texture */
function createSplashRingTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, 12, 32, 32, 30);
  g.addColorStop(0, 'rgba(200, 235, 255, 0)');
  g.addColorStop(0.65, 'rgba(186, 230, 253, 0.7)');
  g.addColorStop(0.85, 'rgba(125, 211, 252, 0.35)');
  g.addColorStop(1, 'rgba(125, 211, 252, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  g.addColorStop(0, 'rgba(1, 3, 8, 0.92)');
  g.addColorStop(0.45, 'rgba(1, 3, 8, 0.52)');
  g.addColorStop(0.8, 'rgba(1, 3, 8, 0.14)');
  g.addColorStop(1, 'rgba(1, 3, 8, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function createMoonGlowTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 126);
  g.addColorStop(0, 'rgba(235, 246, 255, 0.92)');
  g.addColorStop(0.22, 'rgba(147, 214, 255, 0.44)');
  g.addColorStop(0.48, 'rgba(56, 189, 248, 0.14)');
  g.addColorStop(0.75, 'rgba(29, 78, 216, 0.04)');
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

  const base = ctx.createRadialGradient(102, 92, 18, 128, 128, 126);
  base.addColorStop(0, '#f8fbff');
  base.addColorStop(0.58, '#d4e4f7');
  base.addColorStop(0.86, '#8ea9c8');
  base.addColorStop(1, '#3d5675');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);

  const maria = [
    [98, 92, 42, 0.24],
    [146, 112, 34, 0.19],
    [118, 152, 28, 0.17],
    [82, 134, 24, 0.14],
    [164, 80, 22, 0.15],
  ];
  for (const [mx, my, mr, alpha] of maria) {
    const g = ctx.createRadialGradient(mx, my, 4, mx, my, mr);
    g.addColorStop(0, `rgba(56, 78, 110, ${alpha})`);
    g.addColorStop(1, 'rgba(56, 78, 110, 0)');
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
    ctx.fillStyle = 'rgba(72, 92, 122, 0.2)';
    ctx.beginPath();
    ctx.arc(cx, cy, cr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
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
  g.addColorStop(0.6, 'rgba(130, 195, 255, 0.16)');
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
  g.addColorStop(0, 'rgba(18, 42, 74, 0)');
  g.addColorStop(0.38, 'rgba(28, 66, 112, 0.32)');
  g.addColorStop(0.72, 'rgba(14, 34, 64, 0.62)');
  g.addColorStop(1, 'rgba(3, 8, 18, 0.94)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft tapered diagonal volumetric moonlight shaft texture */
function createLightShaftTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 256);
  const gradX = ctx.createLinearGradient(0, 0, 128, 0);
  gradX.addColorStop(0, 'rgba(255, 255, 255, 0)');
  gradX.addColorStop(0.32, 'rgba(255, 255, 255, 0.14)');
  gradX.addColorStop(0.5, 'rgba(255, 255, 255, 0.3)');
  gradX.addColorStop(0.68, 'rgba(255, 255, 255, 0.14)');
  gradX.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = gradX;
  ctx.fillRect(0, 0, 128, 256);

  ctx.globalCompositeOperation = 'destination-in';
  const gradY = ctx.createLinearGradient(0, 0, 0, 256);
  gradY.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
  gradY.addColorStop(0.45, 'rgba(255, 255, 255, 0.42)');
  gradY.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = gradY;
  ctx.fillRect(0, 0, 128, 256);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Industrial warning chevron strip for crumbling / unstable platforms & crushers */
function createHazardChevronTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 32);
  ctx.fillStyle = '#0d141d';
  ctx.fillRect(0, 0, 256, 32);
  ctx.fillStyle = '#d97706';
  for (let x = -32; x < 288; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 32);
    ctx.lineTo(x + 14, 0);
    ctx.lineTo(x + 28, 0);
    ctx.lineTo(x + 14, 32);
    ctx.closePath();
    ctx.fill();
  }
  // Subtle grime wear across hazard stripes
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.fillRect(0, 24, 256, 8);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const panelColorA = createPanelDiffuse('#111c2b', '#050911', '#38bdf8', false);
  const panelColorB = createPanelDiffuse('#220b16', '#0e0208', '#f43f5e', true);
  const panelTopDeckA = createTopDeckTexture('#101c2a', '#7dd3fc', 'rgba(175, 212, 248, 0.08)');
  const panelTopDeckB = createTopDeckTexture('#230e19', '#fb7185', 'rgba(255, 165, 190, 0.08)');
  const panelBump = createPanelBump();
  const panelNormal = createNormalFromBump(panelBump, 3.0);
  const panelRoughness = createPanelRoughness();
  const cityWindowMapA = createCityWindowTexture(false, false);
  const cityWindowMapB = createCityWindowTexture(true, false);
  const cityCurtainMapA = createCityWindowTexture(false, true);
  const cityCurtainMapB = createCityWindowTexture(true, true);
  const skyGradientMapA = createSkyGradientTexture(false);
  const skyGradientMapB = createSkyGradientTexture(true);
  const terminalScreenMap = createTerminalScreenTexture();
  const cloudWispMap = createCloudWispTexture();
  const contactShadowMap = createContactShadowTexture();
  const moonGlowMap = createMoonGlowTexture();
  const moonSurfaceMap = createMoonSurfaceTexture();
  const softGlowDot = createSoftGlowDot();
  const horizonMistMap = createHorizonMistTexture();
  const lightShaftMap = createLightShaftTexture();
  const hazardChevronMap = createHazardChevronTexture();
  const splashRingMap = createSplashRingTexture();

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
    cityCurtainMapA,
    cityCurtainMapB,
    terminalScreenMap,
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
    cityCurtainMapA,
    cityCurtainMapB,
    skyGradientMapA,
    skyGradientMapB,
    terminalScreenMap,
    cloudWispMap,
    contactShadowMap,
    moonGlowMap,
    moonSurfaceMap,
    softGlowDot,
    horizonMistMap,
    lightShaftMap,
    hazardChevronMap,
    splashRingMap,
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
      cityCurtainMapA.dispose();
      cityCurtainMapB.dispose();
      skyGradientMapA.dispose();
      skyGradientMapB.dispose();
      terminalScreenMap.dispose();
      cloudWispMap.dispose();
      contactShadowMap.dispose();
      moonGlowMap.dispose();
      moonSurfaceMap.dispose();
      softGlowDot.dispose();
      horizonMistMap.dispose();
      lightShaftMap.dispose();
      hazardChevronMap.dispose();
      splashRingMap.dispose();
    },
  };
}

import * as THREE from 'three';

export interface MaterialTexturePair {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

function configureTexture(
  tex: THREE.CanvasTexture,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates sun-baked Golden Hour sandstone flagstone diffuse & bump maps.
 */
export function createSandstoneFlagstoneTextures(): MaterialTexturePair {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Rich warm-terracotta grout seams
  ctx.fillStyle = '#bd9c78';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#383838';
  bCtx.fillRect(0, 0, size, size);

  const rows = 8;
  const rowH = size / rows;
  const palette = ['#ebd7ba', '#e5cda9', '#efdcb9', '#dfc39d', '#e8d0ae'];

  let seed = 1337;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let row = 0; row < rows; row++) {
    const cols = 4;
    const colW = size / cols;
    const offset = (row % 2) * (colW * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * colW + offset;
      const y = row * rowH;
      const pad = 4;

      ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
      ctx.fillRect(x + pad, y + pad, colW - pad * 2, rowH - pad * 2);

      // Sunlit top bevel highlight
      ctx.fillStyle = 'rgba(255, 245, 224, 0.28)';
      ctx.fillRect(x + pad, y + pad, colW - pad * 2, 4);

      // Cool subtle bottom shadow edge
      ctx.fillStyle = 'rgba(116, 78, 62, 0.14)';
      ctx.fillRect(x + pad, y + rowH - pad - 3, colW - pad * 2, 3);

      const bVal = 175 + Math.floor(rand() * 52);
      bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bCtx.fillRect(x + pad, y + pad, colW - pad * 2, rowH - pad * 2);
    }
  }

  // Fine wind-blown desert grain
  for (let i = 0; i < 3400; i++) {
    const gx = rand() * size;
    const gy = rand() * size;
    const dark = rand() > 0.5;
    ctx.fillStyle = dark
      ? 'rgba(128, 88, 62, 0.09)'
      : 'rgba(255, 245, 220, 0.13)';
    ctx.fillRect(gx, gy, 2, 2);

    bCtx.fillStyle = dark
      ? 'rgba(85, 85, 85, 0.14)'
      : 'rgba(240, 240, 240, 0.14)';
    bCtx.fillRect(gx, gy, 2, 2);
  }

  return {
    map: configureTexture(new THREE.CanvasTexture(colorCanvas), 7, 7, true),
    bumpMap: configureTexture(new THREE.CanvasTexture(bumpCanvas), 7, 7, false),
  };
}

/**
 * Generates golden sunset wind-rippled sand dune textures.
 */
export function createWindSandTextures(): MaterialTexturePair {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = '#e2b98a';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 2) {
    const wave = Math.sin((y / size) * Math.PI * 28);
    const shade = Math.round(wave * 13);
    const r = Math.min(255, Math.max(0, 228 + shade));
    const g = Math.min(255, Math.max(0, 186 + Math.round(shade * 0.9)));
    const b = Math.min(255, Math.max(0, 138 + Math.round(shade * 0.7)));
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, y, size, 2);

    const bv = Math.round(128 + wave * 60);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(0, y, size, 2);
  }

  let seed = 4242;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle =
      rand() > 0.5 ? 'rgba(155, 102, 65, 0.1)' : 'rgba(255, 240, 205, 0.12)';
    ctx.fillRect(x, y, 5, 1.5);
  }

  return {
    map: configureTexture(new THREE.CanvasTexture(colorCanvas), 14, 14, true),
    bumpMap: configureTexture(new THREE.CanvasTexture(bumpCanvas), 14, 14, false),
  };
}

/**
 * Generates weathered desert limestone with carved golden sun-hieroglyph relief bands.
 */
export function createWeatheredStoneTextures(): MaterialTexturePair {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = '#cca985';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#a0a0a0';
  bCtx.fillRect(0, 0, size, size);

  const bands = 6;
  const bandH = size / bands;
  for (let i = 0; i < bands; i++) {
    const y = i * bandH;
    ctx.fillStyle = i % 2 === 0 ? '#d7b793' : '#caa681';
    ctx.fillRect(0, y + 2, size, bandH - 4);
    ctx.fillStyle = 'rgba(92, 62, 48, 0.26)';
    ctx.fillRect(0, y, size, 2);

    bCtx.fillStyle = '#383838';
    bCtx.fillRect(0, y, size, 3);
  }

  // Carved golden sun-hieroglyph frieze along band 2
  const friezeY = Math.round(bandH * 2.15);
  ctx.strokeStyle = 'rgba(232, 184, 90, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, friezeY);
  ctx.lineTo(size, friezeY);
  ctx.moveTo(0, friezeY + bandH * 0.65);
  ctx.lineTo(size, friezeY + bandH * 0.65);
  ctx.stroke();

  bCtx.strokeStyle = '#ffffff';
  bCtx.lineWidth = 2;
  for (let gx = 16; gx < size; gx += 32) {
    const cy = friezeY + bandH * 0.32;
    ctx.beginPath();
    ctx.moveTo(gx, cy - 8);
    ctx.lineTo(gx + 8, cy);
    ctx.lineTo(gx, cy + 8);
    ctx.lineTo(gx - 8, cy);
    ctx.closePath();
    ctx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(gx, cy - 8);
    bCtx.lineTo(gx + 8, cy);
    bCtx.lineTo(gx, cy + 8);
    bCtx.lineTo(gx - 8, cy);
    bCtx.closePath();
    bCtx.stroke();
  }

  let seed = 9001;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 1400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle =
      rand() > 0.5 ? 'rgba(98, 68, 48, 0.11)' : 'rgba(255, 242, 218, 0.1)';
    ctx.fillRect(x, y, 2, 2);
    bCtx.fillStyle =
      rand() > 0.5 ? 'rgba(60, 60, 60, 0.16)' : 'rgba(235, 235, 235, 0.16)';
    bCtx.fillRect(x, y, 2, 2);
  }

  return {
    map: configureTexture(new THREE.CanvasTexture(colorCanvas), 2, 2, true),
    bumpMap: configureTexture(new THREE.CanvasTexture(bumpCanvas), 2, 2, false),
  };
}

/**
 * Generates a shimmering twilight-turquoise oasis water texture with warm golden reflections.
 */
export function createOasisWaterTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    12,
    size / 2,
    size / 2,
    size / 2,
  );
  grad.addColorStop(0, '#30858a');
  grad.addColorStop(0.58, '#4ba7a4');
  grad.addColorStop(0.88, '#8ad0c5');
  grad.addColorStop(1, '#e8e2ce');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Soft sunlit caustic rings
  ctx.strokeStyle = 'rgba(255, 238, 198, 0.34)';
  ctx.lineWidth = 3;
  for (let r = 22; r < size / 2 - 8; r += 24) {
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  return configureTexture(new THREE.CanvasTexture(canvas), 1, 1, true);
}

/**
 * Soft radial additive glow texture used for torches, Sun-Arrows, beacon aura,
 * low desert sun halo, and arcane wisps (mobile-safe selective bloom look).
 */
let cachedGlowTex: THREE.CanvasTexture | null = null;
export function getGlowSpriteTexture(): THREE.CanvasTexture {
  if (cachedGlowTex) return cachedGlowTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    2,
    size / 2,
    size / 2,
    size / 2,
  );
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.28, 'rgba(255, 240, 200, 0.62)');
  grad.addColorStop(0.65, 'rgba(255, 190, 110, 0.16)');
  grad.addColorStop(1, 'rgba(255, 160, 80, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedGlowTex = tex;
  return tex;
}

/**
 * Soft twilight-indigo contact shadow blob texture to ground characters cleanly.
 */
let cachedShadowTex: THREE.CanvasTexture | null = null;
export function getContactShadowTexture(): THREE.CanvasTexture {
  if (cachedShadowTex) return cachedShadowTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    4,
    size / 2,
    size / 2,
    size / 2,
  );
  grad.addColorStop(0, 'rgba(46, 34, 58, 0.56)');
  grad.addColorStop(0.55, 'rgba(46, 34, 58, 0.24)');
  grad.addColorStop(1, 'rgba(46, 34, 58, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedShadowTex = tex;
  return tex;
}

/**
 * Crimson-and-gold desert tapestry banner texture for archways and rim gates.
 */
export function createBannerTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Deep crimson cloth base
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#a82f35');
  grad.addColorStop(0.7, '#c43e3e');
  grad.addColorStop(1, '#84232c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Gold embroidered border strips
  ctx.fillStyle = '#ecc06b';
  ctx.fillRect(10, 0, 6, h);
  ctx.fillRect(w - 16, 0, 6, h);
  ctx.fillRect(10, 14, w - 20, 6);
  ctx.fillRect(10, h - 34, w - 20, 6);

  // Stylized Golden Sunstone emblem in center
  ctx.strokeStyle = '#f5d284';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(w / 2, h * 0.44, 24, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#f5d284';
  ctx.beginPath();
  ctx.moveTo(w / 2, h * 0.44 - 38);
  ctx.lineTo(w / 2 + 12, h * 0.44);
  ctx.lineTo(w / 2, h * 0.44 + 38);
  ctx.lineTo(w / 2 - 12, h * 0.44);
  ctx.closePath();
  ctx.fill();

  // Tattered bottom notch transparency
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.moveTo(w * 0.25, h);
  ctx.lineTo(w * 0.5, h - 26);
  ctx.lineTo(w * 0.75, h);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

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
 * Generates warm sandstone flagstone diffuse & bump maps using offscreen Canvas.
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

  // Base grout color
  ctx.fillStyle = '#d3c4ac';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#404040';
  bCtx.fillRect(0, 0, size, size);

  const rows = 8;
  const rowH = size / rows;
  const palette = ['#ece3d3', '#e7ddc9', '#efe7d8', '#e3d7c3', '#eadfcd'];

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

      // Subtle bevel highlight inside stone
      ctx.fillStyle = 'rgba(255, 250, 240, 0.24)';
      ctx.fillRect(x + pad, y + pad, colW - pad * 2, 4);

      const bVal = 175 + Math.floor(rand() * 50);
      bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bCtx.fillRect(x + pad, y + pad, colW - pad * 2, rowH - pad * 2);
    }
  }

  // Fine sandy grain speckles
  for (let i = 0; i < 3200; i++) {
    const gx = rand() * size;
    const gy = rand() * size;
    const dark = rand() > 0.5;
    ctx.fillStyle = dark
      ? 'rgba(130, 108, 82, 0.09)'
      : 'rgba(255, 250, 242, 0.12)';
    ctx.fillRect(gx, gy, 2, 2);

    bCtx.fillStyle = dark
      ? 'rgba(90, 90, 90, 0.14)'
      : 'rgba(240, 240, 240, 0.14)';
    bCtx.fillRect(gx, gy, 2, 2);
  }

  return {
    map: configureTexture(new THREE.CanvasTexture(colorCanvas), 7, 7, true),
    bumpMap: configureTexture(new THREE.CanvasTexture(bumpCanvas), 7, 7, false),
  };
}

/**
 * Generates wind-rippled golden desert dune textures for the surrounding vista.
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

  ctx.fillStyle = '#e7d8be';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Wind-swept sand ripple bands
  for (let y = 0; y < size; y += 2) {
    const wave = Math.sin((y / size) * Math.PI * 26);
    const shade = Math.round(wave * 10);
    const r = Math.min(255, Math.max(0, 232 + shade));
    const g = Math.min(255, Math.max(0, 217 + shade));
    const b = Math.min(255, Math.max(0, 190 + shade));
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, y, size, 2);

    const bv = Math.round(128 + wave * 55);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(0, y, size, 2);
  }

  // Subtle organic wind-drift grain
  let seed = 4242;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle =
      rand() > 0.5 ? 'rgba(180, 148, 108, 0.08)' : 'rgba(255, 248, 234, 0.1)';
    ctx.fillRect(x, y, 4, 1.5);
  }

  return {
    map: configureTexture(new THREE.CanvasTexture(colorCanvas), 14, 14, true),
    bumpMap: configureTexture(new THREE.CanvasTexture(bumpCanvas), 14, 14, false),
  };
}

/**
 * Generates chiseled weathered sandstone texture for temple walls, arches, and pillars.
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

  ctx.fillStyle = '#d6c6ad';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#a0a0a0';
  bCtx.fillRect(0, 0, size, size);

  // Horizontal masonry courses
  const bands = 6;
  const bandH = size / bands;
  for (let i = 0; i < bands; i++) {
    const y = i * bandH;
    ctx.fillStyle = i % 2 === 0 ? '#dccdb5' : '#d2c0a6';
    ctx.fillRect(0, y + 2, size, bandH - 4);
    ctx.fillStyle = 'rgba(110, 90, 68, 0.25)';
    ctx.fillRect(0, y, size, 2);

    bCtx.fillStyle = '#383838';
    bCtx.fillRect(0, y, size, 3);
  }

  // Cracks & stone pitting
  let seed = 9001;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 1400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle =
      rand() > 0.5 ? 'rgba(98, 78, 56, 0.1)' : 'rgba(255, 248, 236, 0.1)';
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
 * Generates a shimmering turquoise-mint oasis water texture.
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
  grad.addColorStop(0, '#5fb5ad');
  grad.addColorStop(0.65, '#76c4ba');
  grad.addColorStop(1, '#a9d7ca');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Soft caustic rings
  ctx.strokeStyle = 'rgba(255, 252, 242, 0.28)';
  ctx.lineWidth = 3;
  for (let r = 24; r < size / 2; r += 26) {
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  return configureTexture(new THREE.CanvasTexture(canvas), 1, 1, true);
}

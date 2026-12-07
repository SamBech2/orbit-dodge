import * as THREE from 'three';

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Woven crimson desert fabric with golden geometric embroidery for the Dune Ranger.
 */
let rangerClothCache: THREE.CanvasTexture | null = null;
export function getRangerClothTexture(): THREE.CanvasTexture {
  if (rangerClothCache) return rangerClothCache;
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, s);
  grad.addColorStop(0, '#de4640');
  grad.addColorStop(0.65, '#c43235');
  grad.addColorStop(1, '#98242b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Fine linen cross-weave
  ctx.fillStyle = 'rgba(255, 232, 200, 0.06)';
  for (let i = 0; i < s; i += 4) {
    ctx.fillRect(0, i, s, 1);
    ctx.fillRect(i, 0, 1, s);
  }

  // Golden embroidered trim bands near top & bottom
  ctx.fillStyle = '#efc46c';
  ctx.fillRect(0, s - 32, s, 6);
  ctx.fillRect(0, s - 14, s, 4);
  ctx.strokeStyle = '#f8d98b';
  ctx.lineWidth = 2;
  for (let x = 8; x < s; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, s - 22);
    ctx.lineTo(x + 8, s - 26);
    ctx.lineTo(x + 16, s - 22);
    ctx.lineTo(x + 8, s - 18);
    ctx.closePath();
    ctx.stroke();
  }

  rangerClothCache = finalizeTexture(c, 1, 1);
  return rangerClothCache;
}

/**
 * Hammered & riveted tarnished bronze armor texture with engraved sun inlays
 * for the Brass Juggernaut and armored desert foes.
 */
let bronzeArmorCache: THREE.CanvasTexture | null = null;
export function getBronzeArmorTexture(): THREE.CanvasTexture {
  if (bronzeArmorCache) return bronzeArmorCache;
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, s, s);
  grad.addColorStop(0, '#96714d');
  grad.addColorStop(0.5, '#7c5a3d');
  grad.addColorStop(1, '#5d422d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Armor plate seams
  ctx.strokeStyle = 'rgba(38, 24, 16, 0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 8, s - 16, s - 16);
  ctx.beginPath();
  ctx.moveTo(8, s / 2);
  ctx.lineTo(s - 8, s / 2);
  ctx.stroke();

  // Golden filigree border & corner rivets
  ctx.strokeStyle = 'rgba(235, 190, 102, 0.65)';
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 16, s - 32, s - 32);

  ctx.fillStyle = '#e7bd6b';
  const rivets = [
    [24, 24],
    [s - 24, 24],
    [24, s - 24],
    [s - 24, s - 24],
    [s / 2, 24],
    [s / 2, s - 24],
  ];
  for (const [rx, ry] of rivets) {
    ctx.beginPath();
    ctx.arc(rx, ry, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  bronzeArmorCache = finalizeTexture(c, 1, 1);
  return bronzeArmorCache;
}

/**
 * Glossy segmented crimson-ochre chitin stripes for the Giant Desert Scorpion.
 */
let chitinCache: THREE.CanvasTexture | null = null;
export function getChitinTexture(): THREE.CanvasTexture {
  if (chitinCache) return chitinCache;
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#8b2f2c';
  ctx.fillRect(0, 0, s, s);

  for (let y = 0; y < s; y += 32) {
    const grad = ctx.createLinearGradient(0, y, 0, y + 32);
    grad.addColorStop(0, '#591b1c');
    grad.addColorStop(0.25, '#a83e32');
    grad.addColorStop(0.55, '#c86442');
    grad.addColorStop(0.85, '#7e2928');
    grad.addColorStop(1, '#4b1617');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, s, 32);
  }

  chitinCache = finalizeTexture(c, 1, 1);
  return chitinCache;
}

/**
 * Diamond-patterned emerald & golden sand-viper scale texture.
 */
let viperScaleCache: THREE.CanvasTexture | null = null;
export function getViperScaleTexture(): THREE.CanvasTexture {
  if (viperScaleCache) return viperScaleCache;
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#257976';
  ctx.fillRect(0, 0, s, s);

  const step = 32;
  for (let row = 0; row < s / step + 1; row++) {
    for (let col = 0; col < s / step + 1; col++) {
      const cx = col * step + (row % 2) * (step / 2);
      const cy = row * step;
      ctx.fillStyle = (row + col) % 2 === 0 ? '#35a39b' : '#1f6464';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 13);
      ctx.lineTo(cx + 13, cy);
      ctx.lineTo(cx, cy + 13);
      ctx.lineTo(cx - 13, cy);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(244, 210, 128, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  viperScaleCache = finalizeTexture(c, 2, 2);
  return viperScaleCache;
}

/**
 * Royal burgundy & burnished gold striped Nemes headdress texture for the Pharaoh Warlord.
 */
let nemesCache: THREE.CanvasTexture | null = null;
export function getPharaohNemesTexture(): THREE.CanvasTexture {
  if (nemesCache) return nemesCache;
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  for (let y = 0; y < s; y += 24) {
    ctx.fillStyle = '#4e1d38';
    ctx.fillRect(0, y, s, 14);
    ctx.fillStyle = '#e8ba5c';
    ctx.fillRect(0, y + 14, s, 10);
  }

  nemesCache = finalizeTexture(c, 1, 1);
  return nemesCache;
}

/**
 * Swirling fiery-amber & twilight-violet arcane portal vortex texture for rim Portal Archways.
 */
let vortexCache: THREE.CanvasTexture | null = null;
export function getArcaneVortexTexture(): THREE.CanvasTexture {
  if (vortexCache) return vortexCache;
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const half = s / 2;

  const bg = ctx.createRadialGradient(half, half, 6, half, half, half);
  bg.addColorStop(0, 'rgba(255, 240, 195, 0.95)');
  bg.addColorStop(0.32, 'rgba(255, 142, 72, 0.78)');
  bg.addColorStop(0.68, 'rgba(130, 56, 118, 0.55)');
  bg.addColorStop(1, 'rgba(42, 20, 52, 0)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, s, s);

  // Swirling energy spiral arms
  ctx.save();
  ctx.translate(half, half);
  for (let arm = 0; arm < 5; arm++) {
    ctx.rotate((Math.PI * 2) / 5);
    ctx.strokeStyle = 'rgba(255, 224, 150, 0.65)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let t = 0; t < 3.2; t += 0.12) {
      const r = t * 34;
      const x = Math.cos(t * 1.6) * r;
      const y = Math.sin(t * 1.6) * r;
      if (t === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  vortexCache = tex;
  return tex;
}

/**
 * Glowing geometric summoning rune circle texture for mid-arena ambushes & Boss Rituals.
 */
let runeCircleCache: THREE.CanvasTexture | null = null;
export function getRuneCircleTexture(): THREE.CanvasTexture {
  if (runeCircleCache) return runeCircleCache;
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const half = s / 2;

  // Soft outer glow
  const glow = ctx.createRadialGradient(half, half, 12, half, half, half - 4);
  glow.addColorStop(0, 'rgba(255, 225, 165, 0.35)');
  glow.addColorStop(0.75, 'rgba(255, 140, 70, 0.18)');
  glow.addColorStop(1, 'rgba(255, 120, 60, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, s, s);

  ctx.strokeStyle = 'rgba(255, 242, 208, 0.95)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(half, half, half - 10, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(half, half, half - 28, 0, Math.PI * 2);
  ctx.stroke();

  // Inscribed 8-pointed desert sun star
  ctx.save();
  ctx.translate(half, half);
  for (let sq = 0; sq < 2; sq++) {
    ctx.rotate(Math.PI / 4);
    const side = half - 32;
    ctx.strokeRect(-side * 0.7, -side * 0.7, side * 1.4, side * 1.4);
  }
  // 12 radial rune ticks between the outer rings
  for (let i = 0; i < 12; i++) {
    ctx.rotate((Math.PI * 2) / 12);
    ctx.beginPath();
    ctx.moveTo(0, -(half - 26));
    ctx.lineTo(0, -(half - 12));
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  runeCircleCache = tex;
  return tex;
}

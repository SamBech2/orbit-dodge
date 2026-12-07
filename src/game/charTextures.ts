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
 * Journey-style ceremonial crimson desert robe with intricate embroidered
 * golden geometric hem trim, sunburst chevrons, and subtle woven linen texture.
 * Note: v=0 (bottom of canvas) aligns with bottom hem of LatheGeometry.
 */
let journeyCrimsonCache: THREE.CanvasTexture | null = null;
export function getJourneyCrimsonRobeTexture(): THREE.CanvasTexture {
  if (journeyCrimsonCache) return journeyCrimsonCache;
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  // Rich vermilion-to-crimson ceremonial fabric gradient
  const grad = ctx.createLinearGradient(0, 0, 0, s);
  grad.addColorStop(0.0, '#e8493c');
  grad.addColorStop(0.55, '#c92d31');
  grad.addColorStop(0.86, '#9e1f29');
  grad.addColorStop(1.0, '#7a1722');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Delicate linen weave
  ctx.fillStyle = 'rgba(255, 232, 195, 0.05)';
  for (let i = 0; i < s; i += 6) {
    ctx.fillRect(0, i, s, 1);
    ctx.fillRect(i, 0, 1, s);
  }

  // Ornate golden geometric embroidered border along the bottom hem (near y = s)
  ctx.fillStyle = '#f5cb6e';
  ctx.fillRect(0, s - 78, s, 8);
  ctx.fillRect(0, s - 22, s, 10);

  // Dark crimson inset band between the golden borders
  ctx.fillStyle = '#6c1420';
  ctx.fillRect(0, s - 70, s, 48);

  // Repeating Journey-inspired diamond & chevron gold glyphs inside the hem band
  ctx.strokeStyle = '#ffdf8e';
  ctx.fillStyle = '#f5cb6e';
  ctx.lineWidth = 3.5;
  for (let x = 16; x < s; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, s - 46);
    ctx.lineTo(x + 14, s - 62);
    ctx.lineTo(x + 28, s - 46);
    ctx.lineTo(x + 14, s - 30);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x + 14, s - 46, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Vertical golden embroidered front/back center piping
  ctx.fillStyle = 'rgba(247, 207, 118, 0.85)';
  ctx.fillRect(s * 0.5 - 6, 0, 12, s - 78);
  ctx.fillStyle = '#a8222a';
  ctx.fillRect(s * 0.5 - 2, 0, 4, s - 78);

  // Shoulder gold collar embroidery near top (y = 0)
  ctx.fillStyle = '#f5cb6e';
  ctx.fillRect(0, 22, s, 7);
  ctx.fillRect(0, 38, s, 3);

  journeyCrimsonCache = finalizeTexture(c, 1, 1);
  return journeyCrimsonCache;
}

/**
 * Flowing Journey Hero scarf texture: deep crimson ribbon bordered in bright gold
 * with glowing calligraphic desert glyphs along its center.
 */
let journeyScarfCache: THREE.CanvasTexture | null = null;
export function getJourneyScarfTexture(): THREE.CanvasTexture {
  if (journeyScarfCache) return journeyScarfCache;
  const w = 128;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#dc3c36');
  grad.addColorStop(0.7, '#ba262d');
  grad.addColorStop(1, '#f5c25b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Bright golden edge trim
  ctx.fillStyle = '#ffdf8c';
  ctx.fillRect(0, 0, 12, h);
  ctx.fillRect(w - 12, 0, 12, h);

  // Glowing golden desert runes along the scarf spine
  ctx.strokeStyle = '#fff0bc';
  ctx.lineWidth = 4;
  for (let y = 32; y < h - 44; y += 54) {
    ctx.beginPath();
    ctx.moveTo(w * 0.5, y);
    ctx.lineTo(w * 0.72, y + 18);
    ctx.lineTo(w * 0.5, y + 36);
    ctx.lineTo(w * 0.28, y + 18);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(w * 0.5, y + 8);
    ctx.lineTo(w * 0.5, y + 28);
    ctx.stroke();
  }

  journeyScarfCache = finalizeTexture(c, 1, 1);
  return journeyScarfCache;
}

/**
 * Tattered twilight-indigo wraith cloak color + jagged ragged hem alpha map
 * (for Sand-Wraith Raiders in the Journey silhouette aesthetic).
 */
let wraithCloakColorCache: THREE.CanvasTexture | null = null;
let wraithCloakAlphaCache: THREE.CanvasTexture | null = null;

export function getJourneyWraithCloakTexture(): THREE.CanvasTexture {
  if (wraithCloakColorCache) return wraithCloakColorCache;
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, s);
  grad.addColorStop(0.0, '#2c2748');
  grad.addColorStop(0.45, '#3f3864');
  grad.addColorStop(0.82, '#544a7a');
  grad.addColorStop(1.0, '#27203d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Subtle shadowed fabric folds
  for (let x = 0; x < s; x += 28) {
    const fold = ctx.createLinearGradient(x, 0, x + 28, 0);
    fold.addColorStop(0, 'rgba(18, 14, 34, 0.35)');
    fold.addColorStop(0.5, 'rgba(140, 128, 198, 0.14)');
    fold.addColorStop(1, 'rgba(18, 14, 34, 0.35)');
    ctx.fillStyle = fold;
    ctx.fillRect(x, 0, 28, s);
  }

  // Faint weathered violet-silver tattered edge piping
  ctx.strokeStyle = 'rgba(176, 165, 224, 0.28)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, s - 108);
  ctx.lineTo(s, s - 108);
  ctx.stroke();

  wraithCloakColorCache = finalizeTexture(c, 1, 1);
  return wraithCloakColorCache;
}

export function getJourneyWraithAlphaTexture(): THREE.CanvasTexture {
  if (wraithCloakAlphaCache) return wraithCloakAlphaCache;
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  // Solid white upper cloak, jagged tattered black cutouts at bottom hem (y near s)
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, s, s);

  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.moveTo(0, s);
  const teeth = 16;
  const step = s / teeth;
  for (let i = 0; i <= teeth; i++) {
    const x = i * step;
    // Alternating deep rips and ragged cloth ribbons
    const depth =
      i % 2 === 0
        ? 18 + Math.sin(i * 2.1) * 12
        : 92 + Math.cos(i * 1.7) * 34;
    ctx.lineTo(x, s - depth);
  }
  ctx.lineTo(s, s);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  wraithCloakAlphaCache = tex;
  return wraithCloakAlphaCache;
}

/**
 * Monumental sandstone-ivory & ornate gilded ceremonial robe texture for the
 * Pharaoh Warlord Colossus (matching the radiant golden sovereign silhouette).
 */
let pharaohRobeCache: THREE.CanvasTexture | null = null;
export function getJourneyPharaohRobeTexture(): THREE.CanvasTexture {
  if (pharaohRobeCache) return pharaohRobeCache;
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  // Warm ceremonial ivory-sandstone base
  const grad = ctx.createLinearGradient(0, 0, 0, s);
  grad.addColorStop(0.0, '#f5e4c3');
  grad.addColorStop(0.5, '#e7cca0');
  grad.addColorStop(1.0, '#cfa972');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Broad golden collar & chest embroidery bands
  ctx.fillStyle = '#b97e2c';
  ctx.fillRect(0, 0, s, 96);
  ctx.fillStyle = '#f8d47b';
  ctx.fillRect(0, 12, s, 10);
  ctx.fillRect(0, 78, s, 12);

  // Collar hieroglyph geometric chevron trim
  ctx.strokeStyle = '#ffebad';
  ctx.lineWidth = 4;
  for (let x = 12; x < s; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 66);
    ctx.lineTo(x + 16, 34);
    ctx.lineTo(x + 32, 66);
    ctx.stroke();
  }

  // Ornate central gilded stole running down the front
  ctx.fillStyle = '#b57424';
  ctx.fillRect(s * 0.5 - 38, 96, 76, s - 96);
  ctx.fillStyle = '#f8d47b';
  ctx.fillRect(s * 0.5 - 42, 96, 8, s - 96);
  ctx.fillRect(s * 0.5 + 34, 96, 8, s - 96);

  // Geometric sun-diamond motifs down the center stole
  ctx.strokeStyle = '#ffebad';
  ctx.lineWidth = 3.5;
  for (let y = 128; y < s - 96; y += 52) {
    ctx.beginPath();
    ctx.moveTo(s * 0.5, y);
    ctx.lineTo(s * 0.5 + 22, y + 20);
    ctx.lineTo(s * 0.5, y + 40);
    ctx.lineTo(s * 0.5 - 22, y + 20);
    ctx.closePath();
    ctx.stroke();
  }

  // Lower golden hem border
  ctx.fillStyle = '#c88d32';
  ctx.fillRect(0, s - 56, s, 56);
  ctx.fillStyle = '#ffe194';
  ctx.fillRect(0, s - 62, s, 8);
  ctx.fillRect(0, s - 14, s, 8);

  pharaohRobeCache = finalizeTexture(c, 1, 1);
  return pharaohRobeCache;
}

/**
 * Midnight sapphire & gold embroidered astral robe texture for the Sun-Cult Acolyte.
 */
let acolyteRobeCache: THREE.CanvasTexture | null = null;
export function getJourneyAcolyteRobeTexture(): THREE.CanvasTexture {
  if (acolyteRobeCache) return acolyteRobeCache;
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, s);
  grad.addColorStop(0.0, '#1e3a60');
  grad.addColorStop(0.55, '#254a78');
  grad.addColorStop(1.0, '#172b4a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Gold & turquoise celestial hem trim
  ctx.fillStyle = '#f2c86b';
  ctx.fillRect(0, s - 68, s, 6);
  ctx.fillRect(0, s - 16, s, 6);
  ctx.strokeStyle = '#6fe8e2';
  ctx.lineWidth = 3;
  for (let x = 20; x < s; x += 48) {
    ctx.beginPath();
    ctx.arc(x, s - 40, 12, 0, Math.PI * 2);
    ctx.stroke();
  }

  acolyteRobeCache = finalizeTexture(c, 1, 1);
  return acolyteRobeCache;
}

/**
 * Luminous circular desert calligraphic script ring texture for Pharaoh Warlord's
 * iconic glowing vertical solar halo & orbiting runic ring.
 */
let runeHaloCache: THREE.CanvasTexture | null = null;
export function getJourneyRuneHaloTexture(): THREE.CanvasTexture {
  if (runeHaloCache) return runeHaloCache;
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const half = s / 2;

  ctx.clearRect(0, 0, s, s);

  // Soft golden aura ring band
  const ringGlow = ctx.createRadialGradient(
    half,
    half,
    half * 0.62,
    half,
    half,
    half * 0.98,
  );
  ringGlow.addColorStop(0.0, 'rgba(255, 224, 130, 0)');
  ringGlow.addColorStop(0.45, 'rgba(255, 212, 110, 0.32)');
  ringGlow.addColorStop(0.75, 'rgba(255, 232, 165, 0.45)');
  ringGlow.addColorStop(1.0, 'rgba(255, 196, 84, 0)');
  ctx.fillStyle = ringGlow;
  ctx.fillRect(0, 0, s, s);

  // Crisp luminous outer & inner concentric rings
  ctx.strokeStyle = 'rgba(255, 245, 200, 0.95)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(half, half, half * 0.91, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(half, half, half * 0.72, 0, Math.PI * 2);
  ctx.stroke();

  // 24 geometric calligraphic sun-script glyphs arrayed around the band
  ctx.save();
  ctx.translate(half, half);
  ctx.strokeStyle = 'rgba(255, 246, 208, 0.96)';
  ctx.lineWidth = 4;
  const count = 24;
  for (let i = 0; i < count; i++) {
    ctx.rotate((Math.PI * 2) / count);
    const rMid = half * 0.815;
    ctx.beginPath();
    if (i % 3 === 0) {
      // Diamond sun glyph
      ctx.moveTo(0, -rMid - 14);
      ctx.lineTo(10, -rMid);
      ctx.lineTo(0, -rMid + 14);
      ctx.lineTo(-10, -rMid);
      ctx.closePath();
    } else if (i % 3 === 1) {
      // Tall staff + crossbar glyph
      ctx.moveTo(0, -rMid - 14);
      ctx.lineTo(0, -rMid + 14);
      ctx.moveTo(-9, -rMid - 4);
      ctx.lineTo(9, -rMid - 4);
      ctx.moveTo(-6, -rMid + 7);
      ctx.lineTo(6, -rMid + 7);
    } else {
      // Crescent arc + dot
      ctx.arc(0, -rMid, 9, 0.25 * Math.PI, 1.75 * Math.PI);
    }
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  runeHaloCache = tex;
  return tex;
}

/**
 * Hammered & gilded sandstone-bronze armor texture for Sanctum Sentinel (Juggernaut).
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
  grad.addColorStop(0, '#c89b5d');
  grad.addColorStop(0.5, '#9d7242');
  grad.addColorStop(1, '#6f4c2b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Geometric gilded sunburst inlay
  ctx.strokeStyle = 'rgba(255, 224, 146, 0.85)';
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, s - 28, s - 28);
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, 46, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(s / 2, 26);
  ctx.lineTo(s / 2, s - 26);
  ctx.moveTo(26, s / 2);
  ctx.lineTo(s - 26, s / 2);
  ctx.stroke();

  bronzeArmorCache = finalizeTexture(c, 1, 1);
  return bronzeArmorCache;
}

/**
 * Sleek obsidian-crimson chitin with inlaid golden filigree for the Relic Scorpion.
 */
let chitinCache: THREE.CanvasTexture | null = null;
export function getChitinTexture(): THREE.CanvasTexture {
  if (chitinCache) return chitinCache;
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#3b1c26';
  ctx.fillRect(0, 0, s, s);

  for (let y = 0; y < s; y += 36) {
    const grad = ctx.createLinearGradient(0, y, 0, y + 36);
    grad.addColorStop(0, '#2a121a');
    grad.addColorStop(0.35, '#6b222c');
    grad.addColorStop(0.75, '#4c1822');
    grad.addColorStop(1, '#240e16');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, s, 36);

    // Thin golden inlay seam between plates
    ctx.fillStyle = 'rgba(245, 200, 108, 0.58)';
    ctx.fillRect(0, y + 2, s, 2.5);
  }

  chitinCache = finalizeTexture(c, 1, 1);
  return chitinCache;
}

/**
 * Sleek obsidian-turquoise geometric rune scales for the Sand-Viper.
 */
let viperScaleCache: THREE.CanvasTexture | null = null;
export function getViperScaleTexture(): THREE.CanvasTexture {
  if (viperScaleCache) return viperScaleCache;
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#19454b';
  ctx.fillRect(0, 0, s, s);

  const step = 32;
  for (let row = 0; row < s / step + 1; row++) {
    for (let col = 0; col < s / step + 1; col++) {
      const cx = col * step + (row % 2) * (step / 2);
      const cy = row * step;
      ctx.fillStyle = (row + col) % 2 === 0 ? '#246669' : '#153a40';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 13);
      ctx.lineTo(cx + 13, cy);
      ctx.lineTo(cx, cy + 13);
      ctx.lineTo(cx - 13, cy);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(245, 210, 125, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }

  viperScaleCache = finalizeTexture(c, 2, 2);
  return viperScaleCache;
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

  ctx.save();
  ctx.translate(half, half);
  for (let sq = 0; sq < 2; sq++) {
    ctx.rotate(Math.PI / 4);
    const side = half - 32;
    ctx.strokeRect(-side * 0.7, -side * 0.7, side * 1.4, side * 1.4);
  }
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

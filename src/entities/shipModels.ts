import * as THREE from 'three';
import { getContactShadowTexture, getGlowSpriteTexture } from '../game/textures';
import type { EnemyKind } from '../game/types';
import {
  addCelOutline,
  applyCelFlash,
  collectCelFlashRecords,
  disposeCelObjectTree,
  enableCelShadows,
  makeCelMat,
} from './celMaterial';
import { buildConcept2BHeroHead } from './heroModels';
import type { CharacterRig } from './models';

function addWaterWake(root: THREE.Group, radius: number, opacity = 0.52): void {
  const geo = new THREE.PlaneGeometry(radius * 2.5, radius * 2.5);
  const mat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    color: 0x0b3a58,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(geo, mat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  shadow.userData.noShadow = true;
  root.add(shadow);
}

function finalizeWaterRig(
  root: THREE.Group,
  wakeRadius: number,
  flashTint: number,
  outlineThickness: number,
  updateAnim: (moveSpeed: number, dt: number, attackPulse?: number) => void,
  extra?: {
    setAimYawOffset?: (deltaYaw: number) => void;
    triggerAttack?: () => void;
  },
): CharacterRig {
  addWaterWake(root, wakeRadius);
  enableCelShadows(root);
  addCelOutline(root, outlineThickness, 0x0e1d2e);
  const flashRecords = collectCelFlashRecords(root);
  return {
    root,
    updateAnim,
    setAimYawOffset: extra?.setAimYawOffset,
    triggerAttack: extra?.triggerAttack,
    setHitFlash(active) {
      applyCelFlash(flashRecords, active, flashTint);
    },
    dispose() {
      disposeCelObjectTree(root);
    },
  };
}

/**
 * PLAYABLE HERO — WATERWORLD CORSAIR PIRATE SHIP (Cel-Shaded Gilded Sloop)
 * Features our Concept 2B Corsair Pirate Captain in tricorn hat steering the
 * wooden helm wheel, crimson-and-gold billowing main sail, bowsprit, twin
 * broadside brass cannon batteries, and animated bow wake spray!
 */
export function buildPirateShipRig(): CharacterRig {
  const root = new THREE.Group();
  const hullGroup = new THREE.Group();
  root.add(hullGroup);

  const hullWood = makeCelMat(0x6e3d24);
  const deckWood = makeCelMat(0xa86f42);
  const trimGold = makeCelMat(0xf2c15a, {
    emissive: 0xb87d1a,
    emissiveIntensity: 0.25,
  });
  const sailCrimson = makeCelMat(0xc92d34, { side: THREE.DoubleSide });
  const sailCream = makeCelMat(0xf7ead2, { side: THREE.DoubleSide });
  const cannonBronze = makeCelMat(0x3a3238);
  const captainCoat = makeCelMat(0xb8242e);
  const foamMat = makeCelMat(0xdff8ff, {
    emissive: 0x8be4ff,
    emissiveIntensity: 0.35,
  });

  // Sculpted tapered sloop hull (facing +Z)
  const lowerHull = new THREE.Mesh(
    new THREE.BoxGeometry(1.16, 0.44, 1.85),
    hullWood,
  );
  lowerHull.position.set(0, 0.28, -0.04);
  hullGroup.add(lowerHull);

  // Pointed prow bow wedge facing +Z
  const bowWedge = new THREE.Mesh(new THREE.ConeGeometry(0.68, 0.92, 4), hullWood);
  bowWedge.rotation.x = Math.PI / 2;
  bowWedge.rotation.y = Math.PI / 4;
  bowWedge.scale.set(1.22, 1.0, 0.55);
  bowWedge.position.set(0, 0.32, 1.24);
  hullGroup.add(bowWedge);

  // Raised golden-trimmed stern quarterdeck
  const sternDeck = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 0.36, 0.72),
    hullWood,
  );
  sternDeck.position.set(0, 0.56, -0.68);
  hullGroup.add(sternDeck);

  // Planking deck + gilded gunwale rails
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.08, 1.72), deckWood);
  deck.position.set(0, 0.5, 0.02);
  hullGroup.add(deck);

  for (const s of [-1, 1] as const) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 1.86), trimGold);
    rail.position.set(s * 0.56, 0.56, -0.02);
    hullGroup.add(rail);
  }

  // Forward gilded bowsprit spar
  const bowsprit = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.075, 1.25, 8),
    deckWood,
  );
  bowsprit.rotation.x = Math.PI * 0.42;
  bowsprit.position.set(0, 0.68, 1.56);
  hullGroup.add(bowsprit);

  // Stern lantern glowing warmly
  const lantern = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.14, 0),
    makeCelMat(0xffe680, { emissive: 0xffb824, emissiveIntensity: 1.5 }),
  );
  lantern.position.set(0, 1.05, -1.06);
  hullGroup.add(lantern);

  // Central mast + billowing crimson & cream square sail + top pennant
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.095, 2.55, 8),
    hullWood,
  );
  mast.position.set(0, 1.65, 0.16);
  hullGroup.add(mast);

  const yardarm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 1.88, 8),
    deckWood,
  );
  yardarm.rotation.z = Math.PI / 2;
  yardarm.position.set(0, 2.38, 0.24);
  hullGroup.add(yardarm);

  const sailPivot = new THREE.Group();
  sailPivot.position.set(0, 1.76, 0.34);
  const mainSail = new THREE.Mesh(
    new THREE.CylinderGeometry(0.92, 0.96, 1.18, 12, 1, true, -0.82, 1.64),
    sailCrimson,
  );
  mainSail.rotation.y = Math.PI;
  mainSail.scale.set(1.0, 1.0, 0.48);
  mainSail.position.z = 0.22;
  const sunStripe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.94, 0.98, 0.34, 12, 1, true, -0.82, 1.64),
    sailCream,
  );
  sunStripe.rotation.y = Math.PI;
  sunStripe.scale.set(1.0, 1.0, 0.48);
  sunStripe.position.z = 0.23;
  sailPivot.add(mainSail, sunStripe);
  hullGroup.add(sailPivot);

  const pennant = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.65, 4), trimGold);
  pennant.rotation.x = -Math.PI / 2;
  pennant.position.set(0, 2.94, -0.18);
  hullGroup.add(pennant);

  // 4 Broadside Brass Cannons (2 port, 2 starboard) that recoil on fire
  const cannons: { mesh: THREE.Mesh; baseX: number; side: number }[] = [];
  const cannonGeo = new THREE.CylinderGeometry(0.085, 0.11, 0.42, 8);
  for (const s of [-1, 1] as const) {
    for (const zOff of [-0.15, 0.48]) {
      const c = new THREE.Mesh(cannonGeo, cannonBronze);
      c.rotation.z = s * (Math.PI / 2);
      c.position.set(s * 0.64, 0.56, zOff);
      hullGroup.add(c);
      cannons.push({ mesh: c, baseX: s * 0.64, side: s });
    }
  }

  // Spinning wooden helm wheel + Concept 2B Corsair Pirate Captain!
  const helmWheel = new THREE.Mesh(
    new THREE.TorusGeometry(0.2, 0.032, 6, 12),
    trimGold,
  );
  helmWheel.position.set(0, 1.06, -0.44);
  hullGroup.add(helmWheel);

  const captain = new THREE.Group();
  captain.position.set(0, 0.76, -0.74);
  const capTorso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.22, 0.48, 8),
    captainCoat,
  );
  capTorso.position.y = 0.28;
  const capSash = new THREE.Mesh(
    new THREE.TorusGeometry(0.19, 0.04, 6, 12),
    trimGold,
  );
  capSash.rotation.x = Math.PI / 2;
  capSash.position.y = 0.18;
  const capHead = buildConcept2BHeroHead({
    metalColor: 0xf2c15a,
    tricornHat: true,
  });
  capHead.scale.setScalar(0.9);
  capHead.position.set(0, 0.68, 0.02);
  captain.add(capTorso, capSash, capHead);
  hullGroup.add(captain);

  // Bow foam spray crests
  const foamL = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), foamMat);
  foamL.scale.set(0.8, 0.35, 1.8);
  foamL.position.set(-0.46, 0.12, 1.05);
  const foamR = foamL.clone();
  foamR.position.x = 0.46;
  hullGroup.add(foamL, foamR);

  let phase = 0;
  let aimYawOffset = 0;
  let fireRecoil = 0;

  return finalizeWaterRig(
    root,
    1.18,
    0xffd970,
    0.04,
    (moveSpeed, dt, attackPulse = 0) => {
      const speedNorm = Math.min(1, moveSpeed / 6.5);
      phase += dt * (3.2 + moveSpeed * 0.9);
      fireRecoil = Math.max(0, fireRecoil - dt * 5.2);
      const pulse = Math.max(fireRecoil, attackPulse);

      // Buoyant ocean bob & pitch/roll into waves
      hullGroup.position.y = Math.sin(phase) * 0.09 + 0.05;
      hullGroup.rotation.x = -speedNorm * 0.07 + Math.cos(phase * 0.85) * 0.045;
      hullGroup.rotation.z = Math.sin(phase * 0.72) * 0.065;

      // Billowing sail & lively helm steering
      sailPivot.scale.z = 1 + speedNorm * 0.28 + Math.sin(phase * 1.4) * 0.08;
      helmWheel.rotation.z = Math.sin(phase * 1.2) * 0.45 + aimYawOffset * 0.6;
      captain.rotation.y +=
        (aimYawOffset * 0.55 - captain.rotation.y) * Math.min(1, dt * 14);
      pennant.rotation.y = Math.sin(phase * 2.1) * 0.25;

      // Broadside cannon recoil punch
      for (const c of cannons) {
        c.mesh.position.x = c.baseX - c.side * pulse * 0.18;
      }

      // Dynamic bow foam scaling with speed
      const foamScale = 0.55 + speedNorm * 0.7;
      foamL.scale.set(0.8 * foamScale, 0.35, 1.8 * foamScale);
      foamR.scale.set(0.8 * foamScale, 0.35, 1.8 * foamScale);
    },
    {
      setAimYawOffset(deltaYaw: number) {
        aimYawOffset = THREE.MathUtils.clamp(deltaYaw, -1.6, 1.6);
      },
      triggerAttack() {
        fireRecoil = 1.0;
      },
    },
  );
}

/**
 * 1. CORSAIR BOARDING SKIFF (raider) — Nimble dark-wood pirate rowboat skiff
 * with jagged black-and-white skull sail, bow iron ram, and rowing oars.
 */
function buildBoardingSkiffRig(): CharacterRig {
  const root = new THREE.Group();
  const hull = new THREE.Group();
  root.add(hull);

  const darkWood = makeCelMat(0x472a1c);
  const sailBlack = makeCelMat(0x282633, { side: THREE.DoubleSide });
  const boneWhite = makeCelMat(0xf2ede4);
  const ironMat = makeCelMat(0x7c8691);

  const boat = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.28, 1.24), darkWood);
  boat.position.y = 0.2;
  const prow = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.52, 4), ironMat);
  prow.rotation.x = Math.PI / 2;
  prow.rotation.y = Math.PI / 4;
  prow.position.set(0, 0.22, 0.85);
  hull.add(boat, prow);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.4, 6), darkWood);
  mast.position.set(0, 0.9, 0.08);
  const sail = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.72, 0.06), sailBlack);
  sail.position.set(0, 1.05, 0.14);
  const emblem = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), boneWhite);
  emblem.scale.set(1.0, 1.0, 0.35);
  emblem.position.set(0, 1.06, 0.18);
  hull.add(mast, sail, emblem);

  // Swinging oars
  const oars: THREE.Group[] = [];
  for (const s of [-1, 1] as const) {
    const oarPivot = new THREE.Group();
    oarPivot.position.set(s * 0.34, 0.28, 0.04);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.05, 0.12), darkWood);
    blade.position.x = s * 0.36;
    oarPivot.add(blade);
    hull.add(oarPivot);
    oars.push(oarPivot);
  }

  let phase = Math.random() * 6;
  return finalizeWaterRig(root, 0.74, 0xff8866, 0.05, (moveSpeed, dt) => {
    phase += dt * (4.6 + moveSpeed * 1.4);
    hull.position.y = Math.sin(phase) * 0.08;
    hull.rotation.z = Math.cos(phase * 0.9) * 0.08;
    oars[0].rotation.y = Math.sin(phase * 1.6) * 0.52;
    oars[1].rotation.y = -Math.sin(phase * 1.6) * 0.52;
  });
}

/**
 * 2. REEF HAMMERHEAD SHARK (jackal) — Fast swimming oceanic predator with wide
 * T-shaped hammerhead snout, tall razor dorsal fin, pectoral fins, and whipping tail!
 */
function buildHammerheadSharkRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.28;
  root.add(body);

  const sharkSkin = makeCelMat(0x466d8c);
  const bellyWhite = makeCelMat(0xe6f2f7);
  const eyeMat = makeCelMat(0xffe042, {
    emissive: 0xffaa1a,
    emissiveIntensity: 1.5,
  });

  // Streamlined torpedo shark body
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.92, 6, 12), sharkSkin);
  torso.rotation.x = Math.PI / 2;
  body.add(torso);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), bellyWhite);
  belly.scale.set(0.95, 0.55, 2.2);
  belly.position.set(0, -0.14, 0.04);
  body.add(belly);

  // Iconic wide hammerhead cephalofoil bar + side eyes!
  const hammer = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.14, 0.24), sharkSkin);
  hammer.position.set(0, 0.04, 0.72);
  body.add(hammer);
  for (const s of [-1, 1] as const) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), eyeMat);
    eye.position.set(s * 0.43, 0.04, 0.78);
    body.add(eye);
  }

  // Tall menacing dorsal fin slicing the water + pectoral fins
  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.68, 4), sharkSkin);
  dorsal.scale.set(0.32, 1.0, 1.1);
  dorsal.position.set(0, 0.44, 0.02);
  dorsal.rotation.x = -0.25;
  body.add(dorsal);

  for (const s of [-1, 1] as const) {
    const pec = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.28), sharkSkin);
    pec.position.set(s * 0.44, -0.06, 0.18);
    pec.rotation.y = -s * 0.35;
    body.add(pec);
  }

  // Swishing crescent tail fin
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.04, -0.68);
  const tailShaft = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.55, 6), sharkSkin);
  tailShaft.rotation.x = -Math.PI / 2;
  tailShaft.position.z = -0.22;
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 0.26), sharkSkin);
  tailFin.position.set(0, 0.12, -0.52);
  tailPivot.add(tailShaft, tailFin);
  body.add(tailPivot);

  let phase = Math.random() * 6;
  return finalizeWaterRig(root, 0.85, 0x8ef2ff, 0.045, (moveSpeed, dt) => {
    phase += dt * (6.5 + moveSpeed * 1.8);
    tailPivot.rotation.y = Math.sin(phase) * 0.58;
    body.rotation.y = -Math.sin(phase) * 0.12;
    body.position.y = 0.28 + Math.sin(phase * 0.6) * 0.06;
  });
}

/**
 * 3. ELECTRIC SEA-SERPENT (viper) — Undulating ocean leviathan with turquoise scales,
 * glowing yellow electric dorsal fins, and horned aquatic dragon snout!
 */
function buildElectricSeaSerpentRig(): CharacterRig {
  const root = new THREE.Group();
  const scaleMat = makeCelMat(0x1b9c8c);
  const boltFinMat = makeCelMat(0xfff05a, {
    emissive: 0xffd224,
    emissiveIntensity: 1.2,
  });

  const segments: THREE.Group[] = [];
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Group();
    const r = i === 0 ? 0.28 : 0.25 * (1 - i * 0.11);
    seg.position.set(0, 0.45 + (i % 2 === 0 ? 0.15 : -0.08), 0.72 - i * 0.42);

    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), scaleMat);
    mesh.scale.set(0.95, 0.95, 1.38);
    seg.add(mesh);

    const fin = new THREE.Mesh(new THREE.ConeGeometry(r * 0.35, r * 1.4, 4), boltFinMat);
    fin.position.y = r * 0.88;
    fin.rotation.x = -0.3;
    seg.add(fin);

    if (i === 0) {
      for (const s of [-1, 1] as const) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), boltFinMat);
        eye.position.set(s * 0.16, 0.08, 0.26);
        seg.add(eye);
      }
    }

    root.add(seg);
    segments.push(seg);
  }

  let phase = Math.random() * 6;
  return finalizeWaterRig(root, 0.86, 0xffee58, 0.045, (moveSpeed, dt) => {
    phase += dt * (5.6 + moveSpeed * 1.9);
    for (let i = 0; i < segments.length; i++) {
      segments[i].position.x = Math.sin(phase - i * 0.75) * (0.16 + i * 0.035);
      segments[i].position.y = 0.42 + Math.cos(phase - i * 0.85) * 0.18;
      segments[i].rotation.y = Math.cos(phase - i * 0.75) * 0.34;
    }
  });
}

/**
 * 4. COLOSSAL ARMORED HERMIT-CRAB (scorpion) — Giant crimson reef-crab carrying
 * a towering spiral golden conch shell on its back and waving twin massive pincers!
 */
function buildArmoredHermitCrabRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const crabRed = makeCelMat(0xd93a2b);
  const shellGold = makeCelMat(0xe8c47c);
  const shellStripe = makeCelMat(0xc48b52);
  const eyeMat = makeCelMat(0xfff48c, {
    emissive: 0xffcc22,
    emissiveIntensity: 1.5,
  });

  // Broad crab carapace + towering spiral conch shell
  const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), crabRed);
  thorax.scale.set(1.22, 0.65, 0.96);
  thorax.position.set(0, 0.44, 0.24);
  body.add(thorax);

  const conch = new THREE.Group();
  conch.position.set(0, 0.86, -0.26);
  conch.rotation.x = -0.38;
  const whorl1 = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 10), shellGold);
  const whorl2 = new THREE.Mesh(new THREE.SphereGeometry(0.44, 10, 8), shellStripe);
  whorl2.position.set(0.18, 0.38, -0.24);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.56, 8), shellGold);
  spire.position.set(0.32, 0.72, -0.44);
  spire.rotation.z = -0.35;
  conch.add(whorl1, whorl2, spire);
  body.add(conch);

  // Stalked crab eyes
  for (const s of [-1, 1] as const) {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.24, 6), crabRed);
    stalk.position.set(s * 0.16, 0.74, 0.56);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), eyeMat);
    eye.position.set(s * 0.16, 0.88, 0.58);
    body.add(stalk, eye);
  }

  // Oversized snapping pincer claws
  const claws: THREE.Group[] = [];
  for (const s of [-1, 1] as const) {
    const claw = new THREE.Group();
    claw.position.set(s * 0.52, 0.48, 0.56);
    const pincer = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), crabRed);
    pincer.scale.set(0.9, 0.78, 1.48);
    pincer.position.set(s * 0.14, 0.06, 0.24);
    claw.add(pincer);
    body.add(claw);
    claws.push(claw);
  }

  // 6 armored crab legs
  const legs: THREE.Group[] = [];
  for (let i = 0; i < 3; i++) {
    const zOff = 0.22 - i * 0.28;
    for (const s of [-1, 1] as const) {
      const lp = new THREE.Group();
      lp.position.set(s * 0.52, 0.36, zOff);
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.44, 4, 6), crabRed);
      leg.position.set(s * 0.22, -0.14, 0);
      leg.rotation.z = s * 0.72;
      lp.add(leg);
      body.add(lp);
      legs.push(lp);
    }
  }

  let phase = Math.random() * 6;
  return finalizeWaterRig(root, 1.05, 0xff7755, 0.045, (moveSpeed, dt) => {
    const stride = Math.min(1, moveSpeed / 3.2);
    phase += dt * (5.2 + moveSpeed * 1.9);
    for (let i = 0; i < legs.length; i++) {
      legs[i].rotation.y = Math.sin(phase + (i % 2 === 0 ? 0 : Math.PI)) * 0.32 * stride;
    }
    claws[0].rotation.y = Math.sin(phase * 0.9) * 0.28;
    claws[1].rotation.y = -Math.sin(phase * 0.9) * 0.28;
    body.position.y = Math.abs(Math.sin(phase)) * 0.06 * stride;
  });
}

/**
 * 5. RIVAL RED-SAIL ENEMY BRIGANTINE (juggernaut) — Towering twin-masted rival
 * pirate warship with dark iron-clad hull, jagged prow ram, and crimson battle sails!
 */
function buildEnemyBrigantineRig(): CharacterRig {
  const root = new THREE.Group();
  const hull = new THREE.Group();
  root.add(hull);

  const blackTimber = makeCelMat(0x2a1d24);
  const crimsonSail = makeCelMat(0xb8222a, { side: THREE.DoubleSide });
  const ironMat = makeCelMat(0x5c6670);
  const glowLantern = makeCelMat(0xff7722, {
    emissive: 0xff4400,
    emissiveIntensity: 1.5,
  });

  const mainHull = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.72, 2.45), blackTimber);
  mainHull.position.y = 0.44;
  const prowRam = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.1, 4), ironMat);
  prowRam.rotation.x = Math.PI / 2;
  prowRam.rotation.y = Math.PI / 4;
  prowRam.scale.set(1.2, 1.0, 0.6);
  prowRam.position.set(0, 0.46, 1.65);
  const castle = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.56, 0.82), blackTimber);
  castle.position.set(0, 0.98, -0.82);
  hull.add(mainHull, prowRam, castle);

  // Twin tall battle masts with crimson sails
  for (const [zPos, h, w] of [
    [0.48, 2.5, 1.45],
    [-0.45, 2.1, 1.2],
  ] as [number, number, number][]) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, h, 8), blackTimber);
    mast.position.set(0, 0.65 + h * 0.5, zPos);
    const sail = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.52, 0.08), crimsonSail);
    sail.position.set(0, 0.75 + h * 0.55, zPos + 0.14);
    hull.add(mast, sail);
  }

  // Glowing furnace ports & cannons
  for (const s of [-1, 1] as const) {
    for (const zOff of [-0.55, 0.0, 0.55]) {
      const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.45, 6), ironMat);
      gun.rotation.z = s * (Math.PI / 2);
      gun.position.set(s * 0.82, 0.58, zOff);
      hull.add(gun);
    }
  }
  const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), glowLantern);
  lantern.position.set(0, 1.56, -1.22);
  hull.add(lantern);

  let phase = Math.random() * 6;
  return finalizeWaterRig(root, 1.55, 0xff7744, 0.04, (moveSpeed, dt) => {
    phase += dt * (2.6 + moveSpeed * 0.7);
    hull.position.y = Math.sin(phase) * 0.1;
    hull.rotation.z = Math.cos(phase * 0.8) * 0.065;
  });
}

/**
 * 6. BIOLUMINESCENT STORM-JELLYFISH (acolyte) — Floating luminous violet-and-cyan
 * jellyfish dome with glowing internal storm core and 6 trailing undulating tentacles!
 */
function buildStormJellyfishRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 1.45;
  root.add(body);

  const bellMat = makeCelMat(0x9b5de5, {
    emissive: 0x6230b8,
    emissiveIntensity: 0.65,
  });
  const coreMat = makeCelMat(0x66f5ff, {
    emissive: 0x33ddff,
    emissiveIntensity: 1.6,
  });

  const bell = new THREE.Mesh(
    new THREE.SphereGeometry(0.56, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    bellMat,
  );
  body.add(bell);

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), coreMat);
  core.position.y = -0.05;
  body.add(core);

  const tentacles: THREE.Group[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const tPivot = new THREE.Group();
    tPivot.position.set(Math.cos(a) * 0.34, -0.08, Math.sin(a) * 0.34);
    const strand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.02, 0.92, 6),
      i % 2 === 0 ? coreMat : bellMat,
    );
    strand.position.y = -0.46;
    tPivot.add(strand);
    body.add(tPivot);
    tentacles.push(tPivot);
  }

  let phase = Math.random() * 6;
  return finalizeWaterRig(root, 0.72, 0xb685ff, 0.045, (_moveSpeed, dt, attackPulse = 0) => {
    phase += dt * 3.6;
    const pulse = Math.sin(phase);
    body.position.y = 1.45 + pulse * 0.22;
    bell.scale.set(
      1 + pulse * 0.1 + attackPulse * 0.18,
      1 - pulse * 0.12,
      1 + pulse * 0.1 + attackPulse * 0.18,
    );
    for (let i = 0; i < tentacles.length; i++) {
      tentacles[i].rotation.x = Math.sin(phase * 1.4 + i) * 0.28;
      tentacles[i].rotation.z = Math.cos(phase * 1.2 + i) * 0.24;
    }
  });
}

/**
 * 7. ABYSSAL KRAKEN (warlord) — Colossal crimson-purple deep-sea squid boss with
 * bulbous mantled crown, huge glowing amber eyes, and 8 massive writhing sucker tentacles!
 */
function buildAbyssalKrakenRig(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const krakenMat = makeCelMat(0x8c244b);
  const darkMantle = makeCelMat(0x591538);
  const suckerMat = makeCelMat(0xf0b299);
  const eyeMat = makeCelMat(0xffd633, {
    emissive: 0xffa614,
    emissiveIntensity: 1.8,
  });

  // Towering bulbous Kraken mantle head
  const mantle = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 14), krakenMat);
  mantle.scale.set(0.95, 1.45, 1.05);
  mantle.position.set(0, 1.65, -0.05);
  body.add(mantle);

  // Crown spearhead fins at top of mantle
  for (const s of [-1, 1] as const) {
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.95, 4), darkMantle);
    fin.position.set(s * 0.64, 2.52, -0.15);
    fin.rotation.z = -s * 0.72;
    body.add(fin);

    // Fierce glowing amber boss eyes facing +Z
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), eyeMat);
    eye.position.set(s * 0.44, 1.22, 0.78);
    body.add(eye);
  }

  // 8 Massive Writhing Sucker-Studded Tentacles erupting around the Kraken!
  const tentacles: THREE.Group[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.position.set(Math.cos(a) * 0.72, 0.56, Math.sin(a) * 0.72);
    pivot.rotation.y = -a + Math.PI / 2;

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.58, 0.78),
      new THREE.Vector3(0, 1.15, 1.24),
      new THREE.Vector3(0, 0.62, 1.72),
    ]);
    const arm = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.16, 7, false), krakenMat);
    pivot.add(arm);

    for (let sIdx = 1; sIdx <= 3; sIdx++) {
      const pt = curve.getPoint(sIdx * 0.24);
      const sucker = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 6), suckerMat);
      sucker.position.set(pt.x, pt.y - 0.12, pt.z);
      pivot.add(sucker);
    }

    body.add(pivot);
    tentacles.push(pivot);
  }

  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0xff5e99,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  glow.scale.set(2.8, 2.8, 1);
  glow.position.set(0, 1.6, 0.6);
  body.add(glow);

  let phase = 0;
  let slamAnim = 0;
  return finalizeWaterRig(
    root,
    1.85,
    0xff66aa,
    0.04,
    (_moveSpeed, dt) => {
      phase += dt * 3.4;
      slamAnim = Math.max(0, slamAnim - dt * 1.8);
      body.position.y = Math.sin(phase) * 0.16;
      for (let i = 0; i < tentacles.length; i++) {
        tentacles[i].rotation.x =
          Math.sin(phase * 1.3 + i * 0.85) * 0.34 - Math.sin(slamAnim * Math.PI) * 0.65;
      }
    },
    {
      triggerAttack() {
        slamAnim = 1.0;
      },
    },
  );
}

export function buildWaterworldEnemyRig(kind: EnemyKind): CharacterRig {
  switch (kind) {
    case 'raider':
      return buildBoardingSkiffRig();
    case 'jackal':
      return buildHammerheadSharkRig();
    case 'viper':
      return buildElectricSeaSerpentRig();
    case 'scorpion':
      return buildArmoredHermitCrabRig();
    case 'juggernaut':
      return buildEnemyBrigantineRig();
    case 'acolyte':
      return buildStormJellyfishRig();
    case 'warlord':
      return buildAbyssalKrakenRig();
  }
}

import * as THREE from 'three';
import type { BiomeBuildContext } from './biomeSceneBuilders';
import type { BiomeConfig } from './biomes/types';
import { WATERWORLD_MINI_ATOLLS } from './biomes/waterworld';
import { ARENA_RADIUS } from './constants';
import { createArenaFloorMaterial } from './terrainShader';

function makeStdMat(
  ctx: BiomeBuildContext,
  color: number,
  opts?: {
    roughness?: number;
    metalness?: number;
    emissive?: number;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
    side?: THREE.Side;
    flatShading?: boolean;
  },
): THREE.MeshStandardMaterial {
  return ctx.track(
    new THREE.MeshStandardMaterial({
      color,
      roughness: opts?.roughness ?? 0.78,
      metalness: opts?.metalness ?? 0.06,
      emissive: opts?.emissive ?? 0x000000,
      emissiveIntensity: opts?.emissiveIntensity ?? 0,
      transparent: opts?.transparent ?? false,
      opacity: opts?.opacity ?? 1,
      side: opts?.side ?? THREE.FrontSide,
      flatShading: opts?.flatShading ?? true,
    }),
  );
}

function buildMiniPalm(
  height: number,
  lean: number,
  trunkMat: THREE.Material,
  frondMat: THREE.Material,
  trunkGeo: THREE.BufferGeometry,
  frondGeo: THREE.BufferGeometry,
  ctx: BiomeBuildContext,
): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.scale.set(1, height, 1);
  trunk.position.y = height * 0.5;
  trunk.rotation.z = lean;
  trunk.castShadow = true;
  g.add(trunk);

  const crown = new THREE.Group();
  crown.position.set(-Math.sin(lean) * height * 0.5, height, 0);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const frond = new THREE.Mesh(frondGeo, frondMat);
    frond.position.set(Math.cos(a) * 0.85, -0.1, Math.sin(a) * 0.85);
    frond.rotation.z = -Math.PI * 0.38;
    frond.rotation.y = -a;
    frond.scale.set(1, 1, 0.28);
    crown.add(frond);
  }
  g.add(crown);
  ctx.swayProps.push(crown);
  return g;
}

function buildPineTree(
  scale: number,
  trunkMat: THREE.Material,
  foliageMat: THREE.Material,
  snowMat: THREE.Material | null,
  trunkGeo: THREE.BufferGeometry,
  coneGeo: THREE.BufferGeometry,
): THREE.Group {
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = 1.4 * scale;
  trunk.scale.setScalar(scale);
  tree.add(trunk);

  for (let tier = 0; tier < 3; tier++) {
    const s = (1.15 - tier * 0.25) * scale;
    const cone = new THREE.Mesh(coneGeo, foliageMat);
    cone.scale.set(s, s * 1.15, s);
    cone.position.y = (2.6 + tier * 1.65) * scale;
    cone.castShadow = true;
    tree.add(cone);

    if (snowMat) {
      const cap = new THREE.Mesh(coneGeo, snowMat);
      cap.scale.set(s * 0.88, s * 0.45, s * 0.88);
      cap.position.y = (3.25 + tier * 1.65) * scale;
      tree.add(cap);
    }
  }
  return tree;
}

/**
 * Installs the bespoke organic GLSL biome arena floor (replacing color-swapped tiles)
 * plus rich, unmistakable Near-Perimeter Scenery (`r = 50–76`) visible right from the
 * top-down gameplay camera in ALL 6 BIOMES, and Waterworld's 3 interior Mini-Atoll Islands.
 */
export function buildNearRimScenery(
  config: BiomeConfig,
  ctx: BiomeBuildContext,
): void {
  // 1. Bespoke Organic GLSL Arena Floor for all 5 land biomes (Waterworld keeps seamless ocean!)
  if (config.terrainMode !== 'ocean') {
    const floorGeo = ctx.track(new THREE.CircleGeometry(ARENA_RADIUS + 0.88, 96));
    const floorMat = ctx.track(createArenaFloorMaterial(config.terrainMode));
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = 0.008;
    floorMesh.receiveShadow = true;
    ctx.root.add(floorMesh);

    ctx.customUpdaters.push((_dt, animTime) => {
      floorMat.uniforms.uTime.value = animTime;
    });
  }

  // 2. Biome-Specific Dense Near-Rim Landmarks (`r = 50–76`)
  switch (config.id) {
    case 'desert':
      buildDesertNearRim(ctx);
      break;
    case 'tundra':
      buildTundraNearRim(ctx);
      break;
    case 'rainforest':
      buildRainforestNearRim(ctx);
      break;
    case 'alpine':
      buildAlpineNearRim(ctx);
      break;
    case 'volcanic':
      buildVolcanicNearRim(ctx);
      break;
    case 'waterworld':
      buildWaterworldAtollsAndNearRim(ctx);
      break;
  }
}

function buildDesertNearRim(ctx: BiomeBuildContext): void {
  const sandRock = makeStdMat(ctx, 0xc98256);
  const redMesa = makeStdMat(ctx, 0xa8553b);
  const goldTrim = makeStdMat(ctx, 0xf2c15a, { emissive: 0x996514, emissiveIntensity: 0.25 });
  const tentCrimson = makeStdMat(ctx, 0xc83737, { side: THREE.DoubleSide });
  const tentTeal = makeStdMat(ctx, 0x248b8d, { side: THREE.DoubleSide });
  const trunkMat = makeStdMat(ctx, 0x7a5134);
  const frondMat = makeStdMat(ctx, 0x4c8a3c);
  const poolMat = makeStdMat(ctx, 0x35c2c9, { emissive: 0x166e78, emissiveIntensity: 0.35 });

  const trunkGeo = ctx.track(new THREE.CylinderGeometry(0.16, 0.32, 1, 7));
  const frondGeo = ctx.track(new THREE.ConeGeometry(0.45, 2.2, 4));
  const obeliskGeo = ctx.track(new THREE.CylinderGeometry(0.45, 0.95, 11, 4));
  const rockGeo = ctx.track(new THREE.DodecahedronGeometry(1, 0));
  const tentGeo = ctx.track(new THREE.ConeGeometry(3.4, 3.2, 4));
  const poolGeo = ctx.track(new THREE.CircleGeometry(5.5, 20));

  // Ring of 22 desert palms, outer oases, carved Petra obelisks & merchant tents right at r = 52–72!
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2 + 0.08;
    const r = 53 + (i % 3) * 6.5;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;

    if (i % 5 === 0) {
      // Sunlit outer oasis lagoon + 3 swaying palms
      const pool = new THREE.Mesh(poolGeo, poolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(x, -0.35, z);
      ctx.root.add(pool);

      for (let p = 0; p < 3; p++) {
        const pa = a + (p - 1) * 0.14;
        const palm = buildMiniPalm(
          5.8 + p * 1.1,
          (p - 1) * 0.16,
          trunkMat,
          frondMat,
          trunkGeo,
          frondGeo,
          ctx,
        );
        palm.position.set(x + Math.cos(pa) * 4.8, -0.4, z + Math.sin(pa) * 4.8);
        ctx.root.add(palm);
      }
    } else if (i % 5 === 2) {
      // Tall gilded sandstone obelisk + flanking mesa rocks
      const ob = new THREE.Mesh(obeliskGeo, sandRock);
      ob.position.set(x, 4.8, z);
      ob.rotation.y = a;
      const cap = new THREE.Mesh(
        ctx.track(new THREE.ConeGeometry(0.65, 1.8, 4)),
        goldTrim,
      );
      cap.position.set(x, 11.2, z);
      cap.rotation.y = a;
      ctx.root.add(ob, cap);
    } else if (i % 5 === 3) {
      // Nomad bazaar tent camp (crimson & turquoise cloth pavilions)
      const tent = new THREE.Mesh(tentGeo, i % 2 === 0 ? tentCrimson : tentTeal);
      tent.position.set(x, 1.3, z);
      tent.rotation.y = a + 0.4;
      ctx.root.add(tent);
    } else {
      // Sculpted terracotta sandstone outcrop + desert palm
      const rock = new THREE.Mesh(rockGeo, i % 2 === 0 ? redMesa : sandRock);
      rock.scale.set(3.2 + (i % 3), 2.8 + (i % 4) * 1.2, 2.9);
      rock.position.set(x, 0.9, z);
      rock.rotation.y = a;
      ctx.root.add(rock);
    }
  }
}

function buildTundraNearRim(ctx: BiomeBuildContext): void {
  const trunkMat = makeStdMat(ctx, 0x4b3526);
  const pineMat = makeStdMat(ctx, 0x204d46);
  const snowMat = makeStdMat(ctx, 0xf0f8ff);
  const iceMat = makeStdMat(ctx, 0x76d6f5, { emissive: 0x2478a8, emissiveIntensity: 0.35 });
  const timberMat = makeStdMat(ctx, 0x69452c);
  const lanternMat = makeStdMat(ctx, 0xffc852, { emissive: 0xff9224, emissiveIntensity: 1.5 });

  const trunkGeo = ctx.track(new THREE.CylinderGeometry(0.24, 0.36, 2.8, 6));
  const coneGeo = ctx.track(new THREE.ConeGeometry(1.7, 3.2, 7));
  const bergGeo = ctx.track(new THREE.OctahedronGeometry(1, 0));

  // Dense ring of 34 snow-laden Nordic pines, jagged glacier icebergs & glowing Arctic watchtowers at r = 51–73!
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    const r = 51.5 + (i % 4) * 5.6;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;

    if (i % 8 === 0) {
      // Nordic wooden cliff watchtower with glowing warm amber brazier lantern
      const tower = new THREE.Group();
      tower.position.set(x, -0.4, z);
      const base = new THREE.Mesh(ctx.track(new THREE.BoxGeometry(3.2, 7.5, 3.2)), timberMat);
      base.position.y = 3.75;
      const roof = new THREE.Mesh(ctx.track(new THREE.ConeGeometry(3.0, 2.8, 4)), snowMat);
      roof.position.y = 8.9;
      roof.rotation.y = Math.PI / 4;
      const lamp = new THREE.Mesh(ctx.track(new THREE.SphereGeometry(0.55, 8, 6)), lanternMat);
      lamp.position.y = 6.8;
      tower.add(base, roof, lamp);
      ctx.root.add(tower);
    } else if (i % 4 === 2) {
      // Towering translucent-blue jagged glacier iceberg spire
      const berg = new THREE.Mesh(bergGeo, iceMat);
      berg.scale.set(2.8 + (i % 3), 5.5 + (i % 4) * 1.8, 2.5);
      berg.position.set(x, 2.2, z);
      berg.rotation.y = a;
      ctx.root.add(berg);
    } else {
      // Lush snow-capped Nordic evergreen pine
      const pine = buildPineTree(
        1.15 + (i % 3) * 0.35,
        trunkMat,
        pineMat,
        snowMat,
        trunkGeo,
        coneGeo,
      );
      pine.position.set(x, -0.4, z);
      ctx.root.add(pine);
    }
  }
}

function buildRainforestNearRim(ctx: BiomeBuildContext): void {
  const barkMat = makeStdMat(ctx, 0x523722);
  const deepCanopy = makeStdMat(ctx, 0x1a6b36);
  const brightCanopy = makeStdMat(ctx, 0x38a84b);
  const flowerPink = makeStdMat(ctx, 0xff4f94, { emissive: 0xa81856, emissiveIntensity: 0.25 });
  const flowerGold = makeStdMat(ctx, 0xffd038, { emissive: 0xb87a10, emissiveIntensity: 0.25 });
  const mossyStone = makeStdMat(ctx, 0x556e54);
  const jadeGlow = makeStdMat(ctx, 0x58ffb0, { emissive: 0x26e688, emissiveIntensity: 1.4 });
  const waterFallMat = makeStdMat(ctx, 0x62e8ff, { emissive: 0x2299c8, emissiveIntensity: 0.45 });

  const trunkGeo = ctx.track(new THREE.CylinderGeometry(0.48, 0.85, 8.5, 7));
  const crownGeo = ctx.track(new THREE.DodecahedronGeometry(3.2, 1));
  const fernGeo = ctx.track(new THREE.ConeGeometry(1.4, 2.4, 5));

  // Dense living emerald jungle wall right around r = 50–72!
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const r = 50.5 + (i % 4) * 5.2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;

    if (i % 9 === 0) {
      // Stepped Mayan jungle temple ruin with glowing jade eyes + waterfall cascade
      const ruin = new THREE.Group();
      ruin.position.set(x, -0.4, z);
      ruin.rotation.y = -a + Math.PI / 2;
      for (let step = 0; step < 3; step++) {
        const w = 7.5 - step * 1.8;
        const tier = new THREE.Mesh(ctx.track(new THREE.BoxGeometry(w, 2.4, w)), mossyStone);
        tier.position.y = 1.2 + step * 2.3;
        ruin.add(tier);
      }
      const crystal = new THREE.Mesh(ctx.track(new THREE.OctahedronGeometry(0.9, 0)), jadeGlow);
      crystal.position.y = 8.4;
      const fall = new THREE.Mesh(ctx.track(new THREE.BoxGeometry(1.8, 7.2, 0.35)), waterFallMat);
      fall.position.set(0, 3.6, 3.8);
      ruin.add(crystal, fall);
      ctx.root.add(ruin);
    } else {
      // Towering multi-tiered jungle canopy tree + giant fern & bright tropical flowers
      const tree = new THREE.Group();
      tree.position.set(x, -0.4, z);
      const scale = 0.9 + (i % 3) * 0.32;
      const trunk = new THREE.Mesh(trunkGeo, barkMat);
      trunk.scale.setScalar(scale);
      trunk.position.y = 4.2 * scale;
      const crownA = new THREE.Mesh(crownGeo, i % 2 === 0 ? deepCanopy : brightCanopy);
      crownA.scale.set(1.25 * scale, 0.65 * scale, 1.25 * scale);
      crownA.position.y = 8.2 * scale;
      const crownB = new THREE.Mesh(crownGeo, brightCanopy);
      crownB.scale.set(0.85 * scale, 0.52 * scale, 0.85 * scale);
      crownB.position.set(1.4 * scale, 9.4 * scale, 0.6 * scale);
      const fern = new THREE.Mesh(fernGeo, brightCanopy);
      fern.position.set(-1.6, 1.0, 1.2);
      const bloom = new THREE.Mesh(
        ctx.track(new THREE.OctahedronGeometry(0.65, 0)),
        i % 2 === 0 ? flowerPink : flowerGold,
      );
      bloom.position.set(-1.6, 2.2, 1.2);
      tree.add(trunk, crownA, crownB, fern, bloom);
      ctx.root.add(tree);
    }
  }
}

function buildAlpineNearRim(ctx: BiomeBuildContext): void {
  const trunkMat = makeStdMat(ctx, 0x5c3d26);
  const spruceMat = makeStdMat(ctx, 0x26663d);
  const snowMat = makeStdMat(ctx, 0xf6f9fc);
  const graniteMat = makeStdMat(ctx, 0x7e8894);
  const chaletWood = makeStdMat(ctx, 0x8f5936);
  const slateRoof = makeStdMat(ctx, 0x3b4e63);
  const windowGlow = makeStdMat(ctx, 0xffe078, { emissive: 0xffb224, emissiveIntensity: 1.5 });
  const meadowHill = makeStdMat(ctx, 0x4ca64e);

  const trunkGeo = ctx.track(new THREE.CylinderGeometry(0.24, 0.36, 2.8, 6));
  const coneGeo = ctx.track(new THREE.ConeGeometry(1.65, 3.4, 7));
  const peakGeo = ctx.track(new THREE.ConeGeometry(6.5, 16, 6));

  // Ring of 34 alpine evergreens, charming timber cliff chalets, flower hills & snow-capped peaks at r = 51–74!
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2;
    const r = 51.5 + (i % 4) * 5.8;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;

    if (i % 11 === 0) {
      // Cozy wooden Alpine Chalet with pitched roof & glowing amber windows!
      const chalet = new THREE.Group();
      chalet.position.set(x, -0.3, z);
      chalet.rotation.y = -a + Math.PI / 2;
      const cabin = new THREE.Mesh(ctx.track(new THREE.BoxGeometry(5.6, 3.6, 4.4)), chaletWood);
      cabin.position.y = 1.8;
      const roof = new THREE.Mesh(ctx.track(new THREE.ConeGeometry(4.6, 3.2, 4)), slateRoof);
      roof.position.y = 5.1;
      roof.rotation.y = Math.PI / 4;
      const winL = new THREE.Mesh(ctx.track(new THREE.BoxGeometry(1.1, 1.0, 0.2)), windowGlow);
      winL.position.set(-1.3, 2.0, 2.24);
      const winR = winL.clone();
      winR.position.x = 1.3;
      chalet.add(cabin, roof, winL, winR);
      ctx.root.add(chalet);
    } else if (i % 5 === 2) {
      // Dramatic snow-capped alpine granite peak rising close outside the arena
      const peak = new THREE.Group();
      peak.position.set(x, -1.0, z);
      const s = 0.8 + (i % 3) * 0.28;
      const rock = new THREE.Mesh(peakGeo, graniteMat);
      rock.scale.setScalar(s);
      rock.position.y = 7.5 * s;
      const cap = new THREE.Mesh(peakGeo, snowMat);
      cap.scale.set(s * 0.56, s * 0.48, s * 0.56);
      cap.position.y = 11.4 * s;
      peak.add(rock, cap);
      ctx.root.add(peak);
    } else {
      // Lush sunlit evergreen spruce tree on grassy hillock
      const hill = new THREE.Mesh(ctx.track(new THREE.SphereGeometry(2.6, 8, 6)), meadowHill);
      hill.scale.set(1.2, 0.42, 1.2);
      hill.position.set(x, -0.4, z);
      const pine = buildPineTree(
        1.15 + (i % 3) * 0.34,
        trunkMat,
        spruceMat,
        null,
        trunkGeo,
        coneGeo,
      );
      pine.position.set(x, 0.1, z);
      ctx.root.add(hill, pine);
    }
  }
}

function buildVolcanicNearRim(ctx: BiomeBuildContext): void {
  const obsidianMat = makeStdMat(ctx, 0x261d26);
  const charredRock = makeStdMat(ctx, 0x3b2c33);
  const lavaMat = makeStdMat(ctx, 0xff7b22, {
    emissive: 0xff4400,
    emissiveIntensity: 1.35,
  });

  // Glowing molten lava river moat encircling r = 49–58!
  const moatGeo = ctx.track(new THREE.RingGeometry(ARENA_RADIUS + 1.2, ARENA_RADIUS + 11.5, 64));
  const moat = new THREE.Mesh(moatGeo, lavaMat);
  moat.rotation.x = -Math.PI / 2;
  moat.position.y = -0.35;
  ctx.root.add(moat);

  ctx.customUpdaters.push((_dt, animTime) => {
    lavaMat.emissiveIntensity = 1.15 + Math.sin(animTime * 2.6) * 0.28;
  });

  const spireGeo = ctx.track(new THREE.ConeGeometry(2.2, 11.5, 5));

  // Ring of 28 jagged obsidian spires, volcanic battlements & glowing magma cascades at r = 53–74!
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const r = 55.5 + (i % 4) * 5.2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;

    if (i % 7 === 0) {
      // Obsidian fortress watch-bastion with blazing cauldron crown
      const fort = new THREE.Group();
      fort.position.set(x, -0.5, z);
      const tower = new THREE.Mesh(ctx.track(new THREE.CylinderGeometry(2.4, 3.2, 9.5, 6)), obsidianMat);
      tower.position.y = 4.75;
      const fire = new THREE.Mesh(ctx.track(new THREE.OctahedronGeometry(1.4, 0)), lavaMat);
      fire.position.y = 10.2;
      fort.add(tower, fire);
      ctx.root.add(fort);
    } else {
      // Jagged basalt volcanic spire cluster
      const spire = new THREE.Mesh(spireGeo, i % 2 === 0 ? obsidianMat : charredRock);
      const s = 0.8 + (i % 4) * 0.34;
      spire.scale.set(s, s * 1.15, s);
      spire.position.set(x, 4.2 * s, z);
      spire.rotation.z = Math.cos(a) * 0.24;
      spire.rotation.x = Math.sin(a) * 0.24;
      ctx.root.add(spire);
    }
  }
}

function buildWaterworldAtollsAndNearRim(ctx: BiomeBuildContext): void {
  const sandMat = makeStdMat(ctx, 0xf2d18a);
  const grassMat = makeStdMat(ctx, 0x3ea652);
  const rockMat = makeStdMat(ctx, 0x6e7880);
  const foamMat = makeStdMat(ctx, 0xdff8ff, {
    emissive: 0x72d8e8,
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.78,
  });
  const trunkMat = makeStdMat(ctx, 0x7a4e2f);
  const frondMat = makeStdMat(ctx, 0x3ca346);
  const redStripe = makeStdMat(ctx, 0xd43232);
  const whitePaint = makeStdMat(ctx, 0xf7f5ee);
  const beamMat = ctx.track(
    new THREE.MeshBasicMaterial({
      color: 0xffe88c,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const timberMat = makeStdMat(ctx, 0x694228);
  const flagBlack = makeStdMat(ctx, 0x22202b, { side: THREE.DoubleSide });

  const trunkGeo = ctx.track(new THREE.CylinderGeometry(0.16, 0.3, 1, 7));
  const frondGeo = ctx.track(new THREE.ConeGeometry(0.45, 2.2, 4));

  // A. 3 Interior Palm-Topped Sandy Mini-Atoll Islands matching WATERWORLD_MINI_ATOLLS colliders!
  for (const atoll of WATERWORLD_MINI_ATOLLS) {
    const g = new THREE.Group();
    g.position.set(atoll.x, 0, atoll.z);

    // Turquoise-white surf foam ring
    const surf = new THREE.Mesh(
      ctx.track(new THREE.RingGeometry(atoll.radius * 0.9, atoll.radius * 1.24, 24)),
      foamMat,
    );
    surf.rotation.x = -Math.PI / 2;
    surf.position.y = 0.04;
    g.add(surf);

    // Warm golden sandbar mound
    const mound = new THREE.Mesh(
      ctx.track(new THREE.CylinderGeometry(atoll.radius * 0.76, atoll.radius * 1.0, 0.85, 16)),
      sandMat,
    );
    mound.position.y = 0.38;
    mound.receiveShadow = true;
    mound.castShadow = true;
    g.add(mound);

    // Grassy center knoll + boulder
    const knoll = new THREE.Mesh(
      ctx.track(new THREE.SphereGeometry(atoll.radius * 0.55, 10, 8)),
      grassMat,
    );
    knoll.scale.set(1.1, 0.42, 1.1);
    knoll.position.y = 0.76;
    g.add(knoll);

    const rock = new THREE.Mesh(ctx.track(new THREE.DodecahedronGeometry(0.85, 0)), rockMat);
    rock.position.set(-0.9, 0.9, 0.7);
    g.add(rock);

    // Two leaning tropical palm trees swaying in the ocean breeze
    const palmA = buildMiniPalm(4.6, 0.22, trunkMat, frondMat, trunkGeo, frondGeo, ctx);
    palmA.position.set(0.35, 0.75, -0.2);
    const palmB = buildMiniPalm(3.6, -0.26, trunkMat, frondMat, trunkGeo, frondGeo, ctx);
    palmB.position.set(-0.55, 0.75, -0.45);
    g.add(palmA, palmB);

    ctx.root.add(g);
  }

  // B. Rotating Striped Coastal Lighthouse at NE near-rim (r = 58)!
  const lhGroup = new THREE.Group();
  lhGroup.position.set(Math.cos(-0.68) * 58, 0, Math.sin(-0.68) * 58);
  const lhIsland = new THREE.Mesh(ctx.track(new THREE.CylinderGeometry(5.2, 6.8, 2.2, 14)), rockMat);
  lhIsland.position.y = 0.8;
  lhGroup.add(lhIsland);
  for (let band = 0; band < 4; band++) {
    const seg = new THREE.Mesh(
      ctx.track(new THREE.CylinderGeometry(1.7 - band * 0.16, 1.86 - band * 0.16, 2.8, 12)),
      band % 2 === 0 ? whitePaint : redStripe,
    );
    seg.position.y = 3.2 + band * 2.8;
    lhGroup.add(seg);
  }
  const lampPivot = new THREE.Group();
  lampPivot.position.y = 14.2;
  const beaconCone = new THREE.Mesh(ctx.track(new THREE.ConeGeometry(4.2, 26, 12, 1, true)), beamMat);
  beaconCone.rotation.z = Math.PI / 2;
  beaconCone.position.x = 13;
  lampPivot.add(beaconCone);
  lhGroup.add(lampPivot);
  ctx.root.add(lhGroup);

  ctx.customUpdaters.push((dt) => {
    lampPivot.rotation.y += dt * 0.72;
  });

  // C. Wooden Pirate Fort Dock (NW near-rim) + 12 Palm-Fringed Outer Tropical Islands & Anchored Galleons!
  const fortGroup = new THREE.Group();
  fortGroup.position.set(Math.cos(-2.4) * 58, 0, Math.sin(-2.4) * 58);
  const fortRock = new THREE.Mesh(ctx.track(new THREE.CylinderGeometry(6.2, 7.6, 2.0, 14)), sandMat);
  fortRock.position.y = 0.7;
  const fortTower = new THREE.Mesh(ctx.track(new THREE.BoxGeometry(5.5, 6.4, 5.5)), timberMat);
  fortTower.position.y = 4.6;
  const mastPole = new THREE.Mesh(ctx.track(new THREE.CylinderGeometry(0.14, 0.16, 5.5, 6)), timberMat);
  mastPole.position.y = 10.2;
  const jollyFlag = new THREE.Mesh(ctx.track(new THREE.BoxGeometry(3.2, 1.8, 0.1)), flagBlack);
  jollyFlag.position.set(1.6, 11.8, 0);
  fortGroup.add(fortRock, fortTower, mastPole, jollyFlag);
  ctx.root.add(fortGroup);

  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.2;
    const r = 56 + (i % 3) * 6.5;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    // Skip positions right on top of lighthouse or fort
    if (Math.hypot(x - lhGroup.position.x, z - lhGroup.position.z) < 12) continue;
    if (Math.hypot(x - fortGroup.position.x, z - fortGroup.position.z) < 12) continue;

    const isl = new THREE.Group();
    isl.position.set(x, 0, z);
    const rad = 3.8 + (i % 3) * 1.4;
    const base = new THREE.Mesh(ctx.track(new THREE.CylinderGeometry(rad * 0.72, rad, 1.3, 12)), sandMat);
    base.position.y = 0.4;
    const top = new THREE.Mesh(ctx.track(new THREE.SphereGeometry(rad * 0.68, 10, 8)), grassMat);
    top.scale.set(1.0, 0.55, 1.0);
    top.position.y = 1.1;
    const palm = buildMiniPalm(5.4 + (i % 2) * 1.4, 0.2, trunkMat, frondMat, trunkGeo, frondGeo, ctx);
    palm.position.set(0.4, 1.3, 0);
    isl.add(base, top, palm);
    ctx.root.add(isl);
  }
}

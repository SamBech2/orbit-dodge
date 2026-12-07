import * as THREE from 'three';
import { intersectsArenaStatics } from '../game/collision';
import {
  ARENA_RADIUS,
  OASIS_POOL,
  PALETTE,
  URN_BLAST_DAMAGE,
  URN_BLAST_RADIUS,
} from '../game/constants';
import { getGlowSpriteTexture } from '../game/textures';

export interface UrnBlastEvent {
  x: number;
  z: number;
  radius: number;
  damage: number;
}

export interface InteractablePickupResult {
  healedLotus: boolean;
  collectedRelic: boolean;
  lotusPos: { x: number; z: number } | null;
  relicPos: { x: number; z: number } | null;
}

interface SunstoneUrn {
  group: THREE.Group;
  halo: THREE.Sprite;
  ring: THREE.Mesh;
  x: number;
  z: number;
  radius: number;
  phase: number;
}

interface OasisLotus {
  group: THREE.Group;
  x: number;
  z: number;
  phase: number;
}

interface RelicChest {
  group: THREE.Group;
  x: number;
  z: number;
  phase: number;
}

interface BlastEffect {
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  embers: Array<{
    mesh: THREE.Mesh;
    vx: number;
    vy: number;
    vz: number;
  }>;
  life: number;
  maxLife: number;
  maxRadius: number;
}

/**
 * Manages interactive desert arena props and dynamic events:
 *  - Explosive Sunstone Urns (shoot to trigger fiery AoE blasts & chain reactions)
 *  - Oasis Healing Lotus (periodic emerald-gold bloom inside the Oasis Sanctuary)
 *  - Pharaoh's Treasure Relic Chest (dropped by defeated Warlords for a double upgrade)
 */
export class InteractableManager {
  private readonly scene: THREE.Scene;
  private readonly urns: SunstoneUrn[] = [];
  private readonly relics: RelicChest[] = [];
  private readonly effects: BlastEffect[] = [];
  private lotus: OasisLotus | null = null;

  private urnSpawnTimer = 11;
  private lotusSpawnTimer = 20;

  // Shared geometries & materials
  private readonly urnBodyGeo: THREE.LatheGeometry;
  private readonly urnRingGeo: THREE.RingGeometry;
  private readonly urnTerraMat: THREE.MeshStandardMaterial;
  private readonly urnGoldMat: THREE.MeshStandardMaterial;
  private readonly urnEmberMat: THREE.MeshStandardMaterial;
  private readonly urnGlowMat: THREE.SpriteMaterial;
  private readonly urnRingMat: THREE.MeshBasicMaterial;
  private readonly emberGeo: THREE.OctahedronGeometry;
  private readonly emberMat: THREE.MeshBasicMaterial;
  private readonly blastRingGeo: THREE.RingGeometry;
  private readonly lotusGlowMat: THREE.SpriteMaterial;
  private readonly relicGlowMat: THREE.SpriteMaterial;

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    // Sculpted terracotta amphora urn profile
    const urnPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.32, 0.02),
      new THREE.Vector2(0.46, 0.34),
      new THREE.Vector2(0.5, 0.68),
      new THREE.Vector2(0.36, 0.96),
      new THREE.Vector2(0.24, 1.12),
      new THREE.Vector2(0.34, 1.26),
      new THREE.Vector2(0.28, 1.28),
    ];
    this.urnBodyGeo = new THREE.LatheGeometry(urnPts, 14);
    this.urnRingGeo = new THREE.RingGeometry(0.62, 0.82, 24);
    this.blastRingGeo = new THREE.RingGeometry(0.7, 1.0, 36);
    this.emberGeo = new THREE.OctahedronGeometry(0.18, 0);

    this.urnTerraMat = new THREE.MeshStandardMaterial({
      color: 0xb85237,
      emissive: 0x5c1a0c,
      emissiveIntensity: 0.35,
      roughness: 0.72,
      metalness: 0.08,
    });
    this.urnGoldMat = new THREE.MeshStandardMaterial({
      color: PALETTE.goldInlay,
      emissive: 0x8f5510,
      emissiveIntensity: 0.35,
      roughness: 0.32,
      metalness: 0.65,
    });
    this.urnEmberMat = new THREE.MeshStandardMaterial({
      color: 0xffd175,
      emissive: 0xff7029,
      emissiveIntensity: 1.05,
      roughness: 0.2,
    });
    this.urnGlowMat = new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0xff8a3d,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.urnRingMat = new THREE.MeshBasicMaterial({
      color: 0xff8b45,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.emberMat = new THREE.MeshBasicMaterial({
      color: 0xffad42,
    });
    this.lotusGlowMat = new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0x6ef0c5,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.relicGlowMat = new THREE.SpriteMaterial({
      map: getGlowSpriteTexture(),
      color: 0xffd56b,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
  }

  public reset(): void {
    for (const u of this.urns) {
      this.scene.remove(u.group);
    }
    this.urns.length = 0;

    if (this.lotus) {
      this.scene.remove(this.lotus.group);
      this.lotus = null;
    }

    for (const r of this.relics) {
      this.scene.remove(r.group);
    }
    this.relics.length = 0;

    for (const fx of this.effects) {
      this.scene.remove(fx.ring);
      fx.ringMat.dispose();
      for (const e of fx.embers) {
        this.scene.remove(e.mesh);
      }
    }
    this.effects.length = 0;

    this.urnSpawnTimer = 12;
    this.lotusSpawnTimer = 20;

    // Seed 4 Explosive Sunstone Urns around the ruins at run start
    for (let i = 0; i < 4; i++) {
      this.trySpawnUrn(0, 0);
    }
  }

  public spawnRelicChest(x: number, z: number): void {
    const group = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x452c3e,
      roughness: 0.45,
      metalness: 0.35,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf7cf78,
      emissive: 0xd18a1f,
      emissiveIntensity: 0.42,
      roughness: 0.25,
      metalness: 0.72,
    });
    const gemMat = new THREE.MeshStandardMaterial({
      color: 0x7df5d4,
      emissive: 0x3ecfb0,
      emissiveIntensity: 0.85,
      roughness: 0.18,
    });

    const base = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.56, 0.78), bodyMat);
    base.position.y = 0.28;
    base.castShadow = true;

    const lid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.39, 0.39, 1.12, 10, 1, false, 0, Math.PI),
      bodyMat,
    );
    lid.rotation.z = Math.PI / 2;
    lid.rotation.y = Math.PI / 2;
    lid.position.y = 0.56;
    lid.castShadow = true;

    const bandL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.96, 0.84), goldMat);
    bandL.position.set(-0.36, 0.48, 0);
    const bandR = bandL.clone();
    bandR.position.x = 0.36;

    const clasp = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), gemMat);
    clasp.position.set(0, 0.56, 0.42);

    // Tall golden light shaft so the player immediately spots the Relic Chest
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffd56b,
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.85, 8.0, 16, 1, true),
      beamMat,
    );
    beam.position.y = 4.0;

    const halo = new THREE.Sprite(this.relicGlowMat);
    halo.position.y = 0.9;
    halo.scale.set(2.8, 2.8, 1);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffd56b,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.22, 28), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;

    group.add(base, lid, bandL, bandR, clasp, beam, halo, ring);
    group.position.set(x, 0, z);
    this.scene.add(group);

    this.relics.push({
      group,
      x,
      z,
      phase: 0,
    });
  }

  /**
   * Checks whether a projectile at (x, z) strikes an Explosive Sunstone Urn.
   * Returns the blast payload if detonated.
   */
  public checkProjectileHit(
    x: number,
    z: number,
    projRadius: number,
  ): UrnBlastEvent | null {
    for (let i = this.urns.length - 1; i >= 0; i--) {
      const u = this.urns[i];
      const dx = u.x - x;
      const dz = u.z - z;
      const hitDist = u.radius + projRadius;
      if (dx * dx + dz * dz <= hitDist * hitDist) {
        return this.detonateUrnAt(i);
      }
    }
    return null;
  }

  /**
   * Detonates any Explosive Sunstone Urns caught inside a shockwave radius
   * (enables satisfying chain reactions!).
   */
  public detonateUrnsInRadius(
    cx: number,
    cz: number,
    radius: number,
  ): UrnBlastEvent[] {
    const blasts: UrnBlastEvent[] = [];
    const rSq = radius * radius;
    for (let i = this.urns.length - 1; i >= 0; i--) {
      const u = this.urns[i];
      const dx = u.x - cx;
      const dz = u.z - cz;
      if (dx * dx + dz * dz <= rSq) {
        blasts.push(this.detonateUrnAt(i));
      }
    }
    return blasts;
  }

  public update(
    playerX: number,
    playerZ: number,
    playerRadius: number,
    dt: number,
  ): InteractablePickupResult {
    // 1. Periodic Sunstone Urn respawns (up to 5 active)
    if (this.urns.length < 5) {
      this.urnSpawnTimer -= dt;
      if (this.urnSpawnTimer <= 0) {
        this.trySpawnUrn(playerX, playerZ);
        this.urnSpawnTimer = 13.5;
      }
    }

    for (const u of this.urns) {
      u.phase += dt;
      const pulse = 1 + Math.sin(u.phase * 4.2) * 0.14;
      u.halo.scale.set(1.7 * pulse, 1.7 * pulse, 1);
      u.ring.scale.setScalar(0.95 + Math.sin(u.phase * 3.5) * 0.08);
      u.ring.rotation.z += dt * 0.9;
    }

    // 2. Periodic Oasis Healing Lotus bloom
    let healedLotus = false;
    let lotusPos: { x: number; z: number } | null = null;
    if (!this.lotus) {
      this.lotusSpawnTimer -= dt;
      if (this.lotusSpawnTimer <= 0) {
        this.spawnOasisLotus();
      }
    } else {
      this.lotus.phase += dt;
      this.lotus.group.rotation.y += dt * 1.1;
      this.lotus.group.position.y = 0.14 + Math.sin(this.lotus.phase * 3.0) * 0.1;

      const dx = playerX - this.lotus.x;
      const dz = playerZ - this.lotus.z;
      const collectDist = playerRadius + 1.05;
      if (dx * dx + dz * dz <= collectDist * collectDist) {
        lotusPos = { x: this.lotus.x, z: this.lotus.z };
        this.scene.remove(this.lotus.group);
        this.lotus = null;
        this.lotusSpawnTimer = 26;
        healedLotus = true;
      }
    }

    // 3. Pharaoh's Treasure Relic Chest collection
    let collectedRelic = false;
    let relicPos: { x: number; z: number } | null = null;
    for (let i = this.relics.length - 1; i >= 0; i--) {
      const r = this.relics[i];
      r.phase += dt;
      r.group.position.y = Math.sin(r.phase * 3.2) * 0.08;
      r.group.rotation.y += dt * 0.7;

      const dx = playerX - r.x;
      const dz = playerZ - r.z;
      const collectDist = playerRadius + 1.25;
      if (dx * dx + dz * dz <= collectDist * collectDist) {
        relicPos = { x: r.x, z: r.z };
        this.scene.remove(r.group);
        this.relics.splice(i, 1);
        collectedRelic = true;
        break;
      }
    }

    // 4. Update fiery blast rings & ember bursts
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.life -= dt;
      if (fx.life <= 0) {
        this.scene.remove(fx.ring);
        fx.ringMat.dispose();
        for (const e of fx.embers) {
          this.scene.remove(e.mesh);
        }
        this.effects.splice(i, 1);
        continue;
      }
      const progress = 1 - fx.life / fx.maxLife;
      fx.ring.scale.setScalar(0.5 + progress * fx.maxRadius);
      fx.ringMat.opacity = (1 - progress) * 0.82;
      for (const e of fx.embers) {
        e.vy -= 14 * dt;
        e.mesh.position.x += e.vx * dt;
        e.mesh.position.y = Math.max(0.1, e.mesh.position.y + e.vy * dt);
        e.mesh.position.z += e.vz * dt;
        e.mesh.rotation.x += dt * 7;
        e.mesh.rotation.y += dt * 5;
        e.mesh.scale.setScalar(Math.max(0.01, 1 - progress));
      }
    }

    return {
      healedLotus,
      collectedRelic,
      lotusPos,
      relicPos,
    };
  }

  private detonateUrnAt(index: number): UrnBlastEvent {
    const u = this.urns[index];
    this.scene.remove(u.group);
    this.urns.splice(index, 1);

    this.spawnBlastEffect(u.x, u.z, URN_BLAST_RADIUS);
    return {
      x: u.x,
      z: u.z,
      radius: URN_BLAST_RADIUS,
      damage: URN_BLAST_DAMAGE,
    };
  }

  private spawnBlastEffect(x: number, z: number, maxRadius: number): void {
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff8c3b,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.blastRingGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.1, z);
    ring.scale.setScalar(0.5);
    this.scene.add(ring);

    const embers: BlastEffect['embers'] = [];
    for (let i = 0; i < 12; i++) {
      const mesh = new THREE.Mesh(this.emberGeo, this.emberMat);
      mesh.position.set(x, 0.65, z);
      this.scene.add(mesh);
      const a = (i / 12) * Math.PI * 2 + Math.random() * 0.35;
      const spd = 4.2 + Math.random() * 4.5;
      embers.push({
        mesh,
        vx: Math.cos(a) * spd,
        vy: 4.5 + Math.random() * 3.5,
        vz: Math.sin(a) * spd,
      });
    }

    this.effects.push({
      ring,
      ringMat,
      embers,
      life: 0.48,
      maxLife: 0.48,
      maxRadius,
    });
  }

  private trySpawnUrn(playerX: number, playerZ: number): void {
    for (let attempt = 0; attempt < 24; attempt++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 10 + Math.random() * (ARENA_RADIUS - 17);
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;

      // Avoid player, oasis water, other urns, and static walls/pillars
      if ((x - playerX) ** 2 + (z - playerZ) ** 2 < 8.5 * 8.5) continue;
      if ((x - OASIS_POOL.x) ** 2 + (z - OASIS_POOL.z) ** 2 < (OASIS_POOL.radius + 2.5) ** 2) {
        continue;
      }
      if (intersectsArenaStatics(x, z, 2.0)) continue;
      if (this.urns.some((u) => (u.x - x) ** 2 + (u.z - z) ** 2 < 9.5 * 9.5)) {
        continue;
      }

      const group = new THREE.Group();
      const body = new THREE.Mesh(this.urnBodyGeo, this.urnTerraMat);
      body.castShadow = true;
      body.receiveShadow = true;

      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.49, 0.045, 7, 18),
        this.urnGoldMat,
      );
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.66;

      const emberCore = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.22, 0),
        this.urnEmberMat,
      );
      emberCore.position.y = 1.38;

      const halo = new THREE.Sprite(this.urnGlowMat);
      halo.position.y = 1.35;
      halo.scale.set(1.7, 1.7, 1);

      const ring = new THREE.Mesh(this.urnRingGeo, this.urnRingMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;

      group.add(body, band, emberCore, halo, ring);
      group.position.set(x, 0, z);
      this.scene.add(group);

      this.urns.push({
        group,
        halo,
        ring,
        x,
        z,
        radius: 0.78,
        phase: Math.random() * Math.PI * 2,
      });
      return;
    }
  }

  private spawnOasisLotus(): void {
    const group = new THREE.Group();
    const outerPetalMat = new THREE.MeshStandardMaterial({
      color: 0x4fd1a5,
      emissive: 0x1b7a5e,
      emissiveIntensity: 0.55,
      roughness: 0.35,
    });
    const innerPetalMat = new THREE.MeshStandardMaterial({
      color: 0xffe49e,
      emissive: 0xe6a637,
      emissiveIntensity: 0.72,
      roughness: 0.28,
    });
    const petalGeo = new THREE.ConeGeometry(0.24, 0.68, 5);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const p = new THREE.Mesh(petalGeo, outerPetalMat);
      p.position.set(Math.cos(a) * 0.42, 0.22, Math.sin(a) * 0.42);
      p.rotation.z = -Math.cos(a) * 0.95;
      p.rotation.x = Math.sin(a) * 0.95;
      group.add(p);
    }

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.25;
      const p = new THREE.Mesh(petalGeo, innerPetalMat);
      p.scale.setScalar(0.72);
      p.position.set(Math.cos(a) * 0.24, 0.36, Math.sin(a) * 0.24);
      p.rotation.z = -Math.cos(a) * 0.52;
      p.rotation.x = Math.sin(a) * 0.52;
      group.add(p);
    }

    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 0),
      innerPetalMat,
    );
    core.position.y = 0.46;

    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x7df5cf,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.65, 5.2, 14, 1, true),
      beamMat,
    );
    beam.position.y = 2.6;

    const halo = new THREE.Sprite(this.lotusGlowMat);
    halo.position.y = 0.55;
    halo.scale.set(2.3, 2.3, 1);

    group.add(core, beam, halo);
    const x = OASIS_POOL.x + 0.3;
    const z = OASIS_POOL.z + 0.3;
    group.position.set(x, 0.14, z);
    this.scene.add(group);

    this.lotus = {
      group,
      x,
      z,
      phase: 0,
    };
  }
}

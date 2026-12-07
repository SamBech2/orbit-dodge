import { SunstoneBeacon } from '../entities/beacon';
import { EnemyManager } from '../entities/enemies';
import { preloadAllHumanoidModels } from '../entities/glbCache';
import {
  InteractableManager,
  type UrnBlastEvent,
} from '../entities/interactables';
import { PickupManager } from '../entities/pickups';
import { Player } from '../entities/player';
import { ProjectileManager } from '../entities/projectiles';
import { HudController } from '../ui/hud';
import { CharacterShowcase } from '../ui/showcase';
import { SoundEngine } from './audio';
import {
  BEACON_SCORE_MULTIPLIER,
  BEST_SCORE_STORAGE_KEY,
  COMBO_DECAY_SECONDS,
  FEVER_COMBO_THRESHOLD,
  PALETTE,
  PLAYER_AUTO_AIM_RANGE,
  UPGRADE_CATALOG,
} from './constants';
import { InputController } from './input';
import { ArenaScene } from './scene';
import type { EnemyKind, GamePhase, UpgradeId, UpgradeOption } from './types';

export class GameEngine {
  private readonly arena: ArenaScene;
  private readonly audio: SoundEngine;
  private readonly input: InputController;
  private readonly player: Player;
  private readonly enemies: EnemyManager;
  private readonly projectiles: ProjectileManager;
  private readonly pickups: PickupManager;
  private readonly interactables: InteractableManager;
  private readonly beacon: SunstoneBeacon;
  private readonly hud: HudController;
  private readonly showcase: CharacterShowcase;

  private phase: GamePhase = 'start';
  private rafId = 0;
  private lastTimestamp = 0;
  private tabPaused = false;
  private hitstopTimer = 0;

  private elapsedSeconds = 0;
  private wave = 1;
  private score = 0;
  private bestScore = 0;
  private level = 1;
  private xp = 0;
  private xpToNext = 45;

  private comboCount = 0;
  private comboTimer = 0;
  private feverActive = false;
  private pendingUpgrades = 0;
  private unlockedSolarRain = false;
  private unlockedBlazingChakrams = false;

  private spawnTimer = 0.8;
  private fireTimer = 0;
  private playerInBeacon = false;

  constructor(
    canvas: HTMLCanvasElement,
    joystickBase: HTMLElement,
    joystickKnob: HTMLElement,
  ) {
    // Preload all bundled CC0 KayKit humanoid .glb templates immediately
    void preloadAllHumanoidModels();

    this.arena = new ArenaScene(canvas);
    this.audio = new SoundEngine();
    this.input = new InputController(canvas, joystickBase, joystickKnob, () => {
      this.audio.unlock();
    });
    this.player = new Player(this.arena.scene);
    this.enemies = new EnemyManager(this.arena.scene);
    this.projectiles = new ProjectileManager(this.arena.scene);
    this.pickups = new PickupManager(this.arena.scene);
    this.interactables = new InteractableManager(this.arena.scene);
    this.beacon = new SunstoneBeacon(this.arena.scene);
    this.showcase = new CharacterShowcase();
    this.bestScore = this.loadBestScore();

    this.hud = new HudController({
      onStart: () => {
        if (this.showcase.isModalOpen()) return;
        this.audio.unlock();
        this.startRun();
      },
      onRestart: () => {
        this.audio.unlock();
        this.startRun();
      },
      onPauseToggle: () => this.togglePause(),
      onMuteToggle: () => {
        this.audio.toggleMute();
        this.syncHud();
      },
      onOpenShowcase: () => {
        this.audio.unlock();
        this.showcase.open(0);
      },
      onSelectUpgrade: (id) => this.applyUpgradeAndResume(id),
    });

    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.syncHud();
    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    document.removeEventListener(
      'visibilitychange',
      this.handleVisibilityChange,
    );
    this.input.dispose();
    this.hud.dispose();
    this.showcase.dispose();
    this.arena.dispose();
  }

  private startRun(): void {
    this.player.reset();
    this.enemies.reset();
    this.projectiles.reset();
    this.pickups.reset();
    this.interactables.reset();
    this.beacon.reset();

    this.elapsedSeconds = 0;
    this.wave = 1;
    this.score = 0;
    this.level = 1;
    this.xp = 0;
    this.xpToNext = 45;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.feverActive = false;
    this.pendingUpgrades = 0;
    this.unlockedSolarRain = false;
    this.unlockedBlazingChakrams = false;

    this.spawnTimer = 0.8;
    this.fireTimer = 0.2;
    this.hitstopTimer = 0;
    this.playerInBeacon = false;

    this.phase = 'playing';
    this.input.setEnabled(true);
    this.arena.snapCameraTo(0, 0);
    this.hud.showWaveToast('WAVE 1');
    this.audio.playWave(false);
    this.syncHud();
  }

  private togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.input.setEnabled(false);
      this.syncHud();
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.input.setEnabled(true);
      this.lastTimestamp = performance.now();
      this.syncHud();
    }
  }

  private getComboMultiplier(): number {
    return 1 + Math.min(4, Math.floor(this.comboCount / 4));
  }

  private applyUpgradeAndResume(id: UpgradeId): void {
    this.player.applyUpgrade(id);
    if (id === 'vitality') {
      this.spawnWorldPopup(
        this.player.position.x,
        1.5,
        this.player.position.z,
        '+2 HP',
        'heal',
      );
    }

    // Check newly unlocked weapon evolutions!
    if (!this.unlockedSolarRain && this.player.hasSolarRain()) {
      this.unlockedSolarRain = true;
      this.audio.playBeaconBurst();
      this.arena.addShake(0.32);
      this.hud.showWaveToast('EVOLVED: SOLAR RAIN VOLLEY!', true);
    } else if (
      !this.unlockedBlazingChakrams &&
      this.player.hasBlazingChakrams()
    ) {
      this.unlockedBlazingChakrams = true;
      this.audio.playBeaconBurst();
      this.arena.addShake(0.32);
      this.hud.showWaveToast('EVOLVED: BLAZING ORBIT CHAKRAMS!', true);
    }

    // If a Pharaoh Relic Chest queued another pick, present it immediately
    if (this.pendingUpgrades > 0) {
      this.pendingUpgrades -= 1;
      this.openUpgradeModal();
      return;
    }

    this.phase = 'playing';
    this.input.setEnabled(true);
    this.lastTimestamp = performance.now();
    this.syncHud();
  }

  private triggerLevelUp(): void {
    this.level += 1;
    this.xp -= this.xpToNext;
    this.xpToNext = Math.round(this.xpToNext * 1.32 + 16);
    this.openUpgradeModal();
  }

  private openUpgradeModal(): void {
    this.audio.playLevelUp();
    this.arena.addShake(0.18);
    this.phase = 'levelup';
    this.input.setEnabled(false);

    // Filter out maxed-out upgrades (fallback to full list if everything maxed)
    let pool = UPGRADE_CATALOG.filter(
      (meta) => this.player.upgrades[meta.id] < meta.maxLevel,
    );
    if (pool.length === 0) {
      pool = [...UPGRADE_CATALOG];
    }

    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }

    const options: UpgradeOption[] = pool.slice(0, 3).map((meta) => ({
      id: meta.id,
      title: meta.title,
      description: meta.description,
      icon: meta.icon,
      accent: meta.accent,
      rarity: meta.rarity,
      level: this.player.upgrades[meta.id],
      maxLevel: meta.maxLevel,
    }));

    this.hud.showUpgradeModal(options, this.player.upgrades);
    this.syncHud();
  }

  private endRun(): void {
    this.phase = 'gameover';
    this.input.setEnabled(false);
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.saveBestScore(this.bestScore);
    }
    this.syncHud();
  }

  private readonly loop = (timestamp: number): void => {
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;

    if (this.tabPaused) {
      return;
    }

    const dt = Math.min(Math.max(rawDt, 0), 0.05);

    if (this.phase === 'playing') {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
        this.arena.updateCamera(
          this.player.position.x,
          this.player.position.z,
          dt,
        );
      } else {
        this.updatePlaying(dt);
      }
    } else if (this.phase === 'start') {
      this.player.update({ x: 0, z: 0 }, dt);
      this.arena.updateCamera(0, 0, dt);
    }

    this.arena.render();
  };

  private updatePlaying(dt: number): void {
    this.elapsedSeconds += dt;

    // Combo decay timer
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer <= 0) {
        this.comboCount = 0;
        this.feverActive = false;
      }
    }

    // Escalate wave every 20 seconds (smoother Wave 1 ramp)
    const nextWave = 1 + Math.floor(this.elapsedSeconds / 20);
    if (nextWave > this.wave) {
      this.wave = nextWave;
      const isBossWave = this.wave % 5 === 0;
      this.hud.showWaveToast(
        isBossWave ? `PHARAOH WARLORD • WAVE ${this.wave}` : `WAVE ${this.wave}`,
        isBossWave,
      );
      this.audio.playWave(isBossWave);
      if (isBossWave) {
        this.enemies.queueSpawn(
          'warlord',
          this.wave,
          this.player.position.x,
          this.player.position.z,
          'gate',
          (gateIdx, dur) => this.arena.pulseGate(gateIdx, dur),
        );
      }
    }

    const moveInput = this.input.getVector();
    this.player.update(moveInput, dt);

    // Sunstone Beacon update & full-charge shockwave
    const beaconResult = this.beacon.update(
      this.player.position.x,
      this.player.position.z,
      dt,
    );
    this.playerInBeacon = beaconResult.playerInside;
    if (beaconResult.justCharged) {
      this.triggerBeaconShockwave();
    }

    // Sunstone Nova upgrade pulse
    const nova = this.player.updateNovaReady(dt);
    if (nova) {
      this.triggerRadialShockwave(
        this.player.position.x,
        this.player.position.z,
        nova.radius,
        nova.damage,
      );
      this.audio.playBeaconBurst();
      this.arena.addShake(0.22);
    }

    // Telegraphed wave-scaled enemy spawning
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      const maxEnemies = 14 + this.wave * 4;
      if (this.enemies.getActiveAndPendingCount() < maxEnemies) {
        const batch = this.wave >= 5 ? 2 : 1;
        for (let i = 0; i < batch; i++) {
          const kind = this.pickEnemyKind();
          const useAmbushRing =
            kind === 'viper' ||
            (this.wave >= 2 && kind !== 'jackal' && Math.random() < 0.24);
          this.enemies.queueSpawn(
            kind,
            this.wave,
            this.player.position.x,
            this.player.position.z,
            useAmbushRing ? 'ring' : 'gate',
            (gateIdx, dur) => this.arena.pulseGate(gateIdx, dur),
          );
        }
      }
      const baseInterval = Math.max(0.48, 1.7 - (this.wave - 1) * 0.11);
      this.spawnTimer = this.beacon.active ? baseInterval * 0.82 : baseInterval;
    }

    // Auto-aim target reticle, independent upper-body aim-while-running & auto-fire
    const target = this.enemies.findNearest(
      this.player.position.x,
      this.player.position.z,
      PLAYER_AUTO_AIM_RANGE,
    );
    this.player.setTargetReticle(target, dt);
    this.player.updateAimTarget(target, dt);

    this.fireTimer -= dt;
    if (this.fireTimer <= 0 && target) {
      this.player.faceTowards(target.x, target.z);
      this.player.triggerMuzzleFlash();
      this.projectiles.fireVolley(
        this.player.position.x,
        this.player.position.z,
        target.x,
        target.z,
        this.player.getProjectileCount(),
        this.player.getPierceCount(),
        this.player.hasSolarRain(),
      );
      this.audio.playShoot(this.playerInBeacon || this.feverActive);
      this.fireTimer = this.player.getFireInterval(
        this.playerInBeacon,
        this.feverActive,
      );
    }

    // Update entities & boss phases
    this.enemies.update(
      this.player.position.x,
      this.player.position.z,
      this.beacon.active,
      dt,
      this.arena.camera.quaternion,
      {
        onAcolyteFire: () => this.audio.playSniperFire(),
        onBossMaterialize: () => {
          this.arena.addShake(0.6);
          this.audio.playBeaconBurst();
        },
        onWarlordSlam: (sx, sz, radius) => {
          this.arena.addShake(0.5);
          this.audio.playBeaconBurst();
          const dx = this.player.position.x - sx;
          const dz = this.player.position.z - sz;
          const hitR = radius + this.player.radius * 0.6;
          if (dx * dx + dz * dz <= hitR * hitR) {
            this.applyPlayerDamage(dx, dz);
          }
        },
        onWarlordSummon: (sx, sz) => {
          this.audio.playWave(true);
          this.arena.addShake(0.35);
          this.hud.showWaveToast('WARLORD SUMMONS JACKALS!', true);
          this.enemies.queuePackAt('jackal', this.wave, sx, sz, 3);
        },
      },
    );
    this.projectiles.update(dt);

    // Resolve collisions
    this.resolveProjectileHits();
    this.resolveShieldHits();
    this.resolvePlayerHits();

    // Update interactive arena events (Sunstone Urns, Oasis Healing Lotus, Pharaoh Relic Chest)
    const interactResult = this.interactables.update(
      this.player.position.x,
      this.player.position.z,
      this.player.radius,
      dt,
    );
    if (interactResult.healedLotus && interactResult.lotusPos) {
      const healed = this.player.heal(1);
      this.player.triggerSpeedSurge();
      this.audio.playPickup(true);
      this.spawnWorldPopup(
        interactResult.lotusPos.x,
        1.6,
        interactResult.lotusPos.z,
        healed ? 'OASIS LOTUS • +1 HP & SURGE!' : 'OASIS LOTUS • SPEED SURGE!',
        'heal',
      );
    }
    if (interactResult.collectedRelic && interactResult.relicPos) {
      this.score += 250;
      this.spawnWorldPopup(
        interactResult.relicPos.x,
        1.8,
        interactResult.relicPos.z,
        'RELIC CHEST • 2× UPGRADE!',
        'gold',
      );
      this.hud.showWaveToast('PHARAOH RELIC • DOUBLE UPGRADE!', true);
      this.pendingUpgrades += 1;
      this.openUpgradeModal();
      return;
    }

    // Collect XP shards
    const collected = this.pickups.updateAndCollect(
      this.player.position.x,
      this.player.position.z,
      this.player.radius + 0.58,
      this.player.getMagnetRadius(),
      this.player.getMagnetPullSpeed(),
      dt,
    );
    if (collected.count > 0) {
      this.player.triggerPop(1.14);
      this.audio.playPickup(collected.hasGold);
      const scoreMultiplier =
        (this.playerInBeacon ? BEACON_SCORE_MULTIPLIER : 1) *
        this.getComboMultiplier();
      const gainedScore = collected.score * scoreMultiplier;
      this.score += gainedScore;
      this.xp += collected.xp;
      this.spawnWorldPopup(
        this.player.position.x,
        1.55,
        this.player.position.z,
        `+${collected.xp} XP`,
        collected.hasGold ? 'gold' : 'xp',
      );
      if (this.xp >= this.xpToNext) {
        this.triggerLevelUp();
      }
    }

    // Smooth camera follow
    this.arena.updateCamera(
      this.player.position.x,
      this.player.position.z,
      dt,
    );

    this.syncHud();
  }

  private handleUrnBlast(blast: UrnBlastEvent, chainDepth = 0): void {
    this.audio.playBeaconBurst();
    this.arena.addShake(0.4);
    this.spawnWorldPopup(
      blast.x,
      1.8,
      blast.z,
      chainDepth > 0 ? 'CHAIN BLAST!' : 'URN BLAST!',
      'gold',
    );
    this.triggerRadialShockwave(
      blast.x,
      blast.z,
      blast.radius,
      blast.damage,
      chainDepth,
    );
  }

  private triggerBeaconShockwave(): void {
    this.audio.playBeaconBurst();
    this.arena.addShake(0.45);
    this.triggerRadialShockwave(this.beacon.x, this.beacon.z, 11.5, 4);

    const healed = this.player.heal(1);
    this.score += 150;
    this.spawnWorldPopup(
      this.beacon.x,
      2.2,
      this.beacon.z,
      healed ? 'SUNSTONE BURST! +1 HP' : 'SUNSTONE BURST! +150',
      healed ? 'heal' : 'gold',
    );
  }

  private triggerRadialShockwave(
    cx: number,
    cz: number,
    radius: number,
    damage: number,
    chainDepth = 0,
  ): void {
    const radiusSq = radius * radius;

    for (let i = this.enemies.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies.enemies[i];
      const dx = e.x - cx;
      const dz = e.z - cz;
      const distSq = dx * dx + dz * dz;
      if (distSq <= radiusSq) {
        const dist = Math.sqrt(distSq) || 1;
        const killed = this.enemies.damageEnemy(
          e,
          damage,
          (dx / dist) * 11,
          (dz / dist) * 11,
        );
        if (killed) {
          this.handleEnemyKilled(e.x, e.z, e.kind, e.score, e.xp);
        }
      }
    }

    // Chain-detonate nearby Explosive Sunstone Urns
    if (chainDepth < 2) {
      const chained = this.interactables.detonateUrnsInRadius(cx, cz, radius);
      for (const blast of chained) {
        this.handleUrnBlast(blast, chainDepth + 1);
      }
    }
  }

  private pickEnemyKind(): EnemyKind {
    const r = Math.random();
    if (this.wave >= 4 && r < 0.14) {
      return 'acolyte';
    }
    if (this.wave >= 4 && r < 0.26) {
      return 'juggernaut';
    }
    if (this.wave >= 3 && r < 0.42) {
      return 'scorpion';
    }
    if (this.wave >= 2 && r < 0.6) {
      return 'viper';
    }
    if (r < (this.wave === 1 ? 0.22 : 0.76)) {
      return 'jackal';
    }
    return 'raider';
  }

  private resolveProjectileHits(): void {
    for (let i = this.projectiles.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles.projectiles[i];
      let removed = false;

      // Check Explosive Sunstone Urns along projectile flight path
      const urnBlast = this.interactables.checkProjectileHit(
        p.x,
        p.z,
        p.radius,
      );
      if (urnBlast) {
        this.handleUrnBlast(urnBlast);
        if (p.pierceLeft > 0) {
          p.pierceLeft -= 1;
        } else {
          this.projectiles.removeAt(i);
          continue;
        }
      }

      for (let j = this.enemies.enemies.length - 1; j >= 0; j--) {
        const e = this.enemies.enemies[j];
        if (p.hitEnemyIds.has(e.id)) continue;

        const dx = e.x - p.x;
        const dz = e.z - p.z;
        const hitDist = e.radius + p.radius;
        if (dx * dx + dz * dz <= hitDist * hitDist) {
          p.hitEnemyIds.add(e.id);
          const speed = Math.hypot(p.vx, p.vz) || 1;
          const kb = 3.2;
          const killed = this.enemies.damageEnemy(
            e,
            p.damage,
            (p.vx / speed) * kb,
            (p.vz / speed) * kb,
          );

          if (killed) {
            this.handleEnemyKilled(e.x, e.z, e.kind, e.score, e.xp);
          } else {
            this.audio.playHit();
          }

          if (p.pierceLeft > 0) {
            p.pierceLeft -= 1;
          } else {
            this.projectiles.removeAt(i);
            removed = true;
            break;
          }
        }
      }

      if (removed) continue;
    }
  }

  private resolveShieldHits(): void {
    const orbs = this.player.getShieldOrbPositions();
    if (orbs.length === 0) return;

    for (const orb of orbs) {
      for (let j = this.enemies.enemies.length - 1; j >= 0; j--) {
        const e = this.enemies.enemies[j];
        if (e.shieldHitCooldown > 0) continue;

        const dx = e.x - orb.x;
        const dz = e.z - orb.z;
        const hitDist = e.radius + orb.radius;
        if (dx * dx + dz * dz <= hitDist * hitDist) {
          e.shieldHitCooldown = 0.35;
          const pdx = e.x - this.player.position.x;
          const pdz = e.z - this.player.position.z;
          const dist = Math.hypot(pdx, pdz) || 1;
          const killed = this.enemies.damageEnemy(
            e,
            orb.damage,
            (pdx / dist) * 8.5,
            (pdz / dist) * 8.5,
          );
          if (killed) {
            this.handleEnemyKilled(e.x, e.z, e.kind, e.score, e.xp);
          } else {
            this.audio.playHit();
          }
        }
      }
    }
  }

  private resolvePlayerHits(): void {
    // 1. Enemy body collisions
    for (const e of this.enemies.enemies) {
      const dx = this.player.position.x - e.x;
      const dz = this.player.position.z - e.z;
      const hitDist = this.player.radius + e.radius - 0.1;
      if (dx * dx + dz * dz <= hitDist * hitDist) {
        if (this.applyPlayerDamage(dx, dz, e)) {
          return;
        }
      }
    }

    // 2. Enemy sniper projectile collisions
    for (let i = this.enemies.enemyProjectiles.length - 1; i >= 0; i--) {
      const ep = this.enemies.enemyProjectiles[i];
      const dx = this.player.position.x - ep.x;
      const dz = this.player.position.z - ep.z;
      const hitDist = this.player.radius + ep.radius;
      if (dx * dx + dz * dz <= hitDist * hitDist) {
        this.enemies.removeEnemyProjectileAt(i);
        if (this.applyPlayerDamage(dx, dz)) {
          return;
        }
      }
    }
  }

  private applyPlayerDamage(
    dx: number,
    dz: number,
    attacker?: { vx: number; vz: number },
  ): boolean {
    const tookDamage = this.player.takeDamage(1);
    if (!tookDamage) return false;

    // Taking damage breaks kill-streak combo & Sunstone Fever
    this.comboCount = 0;
    this.comboTimer = 0;
    this.feverActive = false;

    this.audio.playPlayerHit();
    this.arena.addShake(0.45);
    this.hitstopTimer = 0.04;
    this.enemies.spawnImpactRing(
      this.player.position.x,
      this.player.position.z,
      PALETTE.player,
      2.6,
    );

    if (attacker) {
      const dist = Math.hypot(dx, dz) || 1;
      attacker.vx -= (dx / dist) * 6.5;
      attacker.vz -= (dz / dist) * 6.5;
    }

    if (this.player.hp <= 0) {
      this.endRun();
      return true;
    }
    return false;
  }

  private handleEnemyKilled(
    x: number,
    z: number,
    kind: EnemyKind,
    baseScore: number,
    xp: number,
  ): void {
    // Ramp kill-streak combo & ignite Sunstone Fever at 12+ streak
    this.comboCount += 1;
    this.comboTimer = COMBO_DECAY_SECONDS;
    if (!this.feverActive && this.comboCount >= FEVER_COMBO_THRESHOLD) {
      this.feverActive = true;
      this.audio.playBeaconBurst();
      this.arena.addShake(0.28);
      this.hud.showWaveToast('SUNSTONE FEVER! +30% FIRE RATE', true);
    }

    const totalMult =
      (this.playerInBeacon ? BEACON_SCORE_MULTIPLIER : 1) *
      this.getComboMultiplier();

    const heavy =
      kind === 'juggernaut' || kind === 'scorpion' || kind === 'warlord';
    this.audio.playKill(heavy);
    if (kind === 'warlord') {
      this.arena.addShake(0.55);
      this.hitstopTimer = 0.045;
    } else if (kind === 'juggernaut' || kind === 'scorpion') {
      this.arena.addShake(0.22);
    }

    const gained = baseScore * totalMult;
    this.score += gained;
    this.spawnWorldPopup(
      x,
      1.2,
      z,
      totalMult > 1 ? `+${gained} (${totalMult}×)` : `+${gained}`,
      totalMult > 1 || kind === 'warlord' ? 'gold' : 'score',
    );

    if (kind === 'warlord') {
      // Pharaoh Warlord drops a Treasure Relic Chest + celebratory golden shards
      this.interactables.spawnRelicChest(x, z);
      this.hud.showWaveToast('PHARAOH RELIC CHEST DROPPED!', true);
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2;
        this.pickups.spawnShard(
          x + Math.cos(a) * 1.35,
          z + Math.sin(a) * 1.35,
          Math.round(xp / 4),
          true,
        );
      }
    } else {
      const isGold =
        kind === 'juggernaut' || kind === 'scorpion' || Math.random() < 0.14;
      this.pickups.spawnShard(x, z, xp, isGold);
    }
  }

  private spawnWorldPopup(
    x: number,
    y: number,
    z: number,
    text: string,
    variant: 'score' | 'xp' | 'gold' | 'heal',
  ): void {
    const pt = this.arena.projectToScreen(x, y, z);
    if (pt.inFront) {
      this.hud.spawnPopup(pt.x, pt.y, text, variant);
    }
  }

  private syncHud(): void {
    const beaconScreenPos = this.beacon.active
      ? this.arena.projectToScreen(this.beacon.x, 1.5, this.beacon.z)
      : null;
    const gateWarningScreenPos =
      this.phase === 'playing'
        ? this.arena.getOffscreenPulsingGateScreenPos(
            this.player.position.x,
            this.player.position.z,
          )
        : null;

    this.hud.render({
      phase: this.phase,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      xp: this.xp,
      xpToNext: this.xpToNext,
      level: this.level,
      wave: this.wave,
      score: this.score,
      bestScore: Math.max(this.bestScore, this.score),
      elapsedSeconds: this.elapsedSeconds,
      beaconActive: this.beacon.active,
      beaconRemaining: this.beacon.remaining,
      beaconCharge: this.beacon.charge,
      beaconTriggered: this.beacon.triggered,
      playerInBeacon: this.playerInBeacon,
      beaconScreenPos,
      gateWarningScreenPos,
      comboCount: this.comboCount,
      comboTimer: this.comboTimer,
      comboMaxTimer: COMBO_DECAY_SECONDS,
      feverActive: this.feverActive,
      evolutions: this.player.getEvolutions(),
      muted: this.audio.isMuted(),
      upgrades: this.player.upgrades,
    });
  }

  private readonly handleVisibilityChange = (): void => {
    this.tabPaused = document.hidden;
    if (document.hidden) {
      this.input.reset();
    } else {
      this.lastTimestamp = performance.now();
    }
  };

  private loadBestScore(): number {
    try {
      const raw = window.localStorage.getItem(BEST_SCORE_STORAGE_KEY);
      const parsed = raw ? Number.parseInt(raw, 10) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch {
      return 0;
    }
  }

  private saveBestScore(value: number): void {
    try {
      window.localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(value));
    } catch {
      // Ignore storage errors in restricted/private contexts
    }
  }
}

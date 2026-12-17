import {
  ArenaEventManager,
  type ArenaPlayerModifiers,
} from '../entities/arenaEvents';
import { SunstoneBeacon } from '../entities/beacon';
import { EnemyManager, type EnemyEntity } from '../entities/enemies';
import {
  InteractableManager,
  type UrnBlastEvent,
} from '../entities/interactables';
import { PickupManager } from '../entities/pickups';
import { Player } from '../entities/player';
import { RealmPortal } from '../entities/portal';
import { ProjectileManager } from '../entities/projectiles';
import { HudController } from '../ui/hud';
import { CharacterShowcase } from '../ui/showcase';
import { SoundEngine } from './audio';
import {
  createShuffledBiomeOrder,
  loadClearedBiomes,
  markBiomeCleared,
  type BiomeConfig,
} from './biomes';
import { setActiveArenaLayout } from './collision';
import {
  BANISHES_PER_REALM,
  BEACON_SCORE_MULTIPLIER,
  BEST_SCORE_STORAGE_KEY,
  COMBO_DECAY_SECONDS,
  ELITE_AFFIXES,
  ELITE_AFFIX_IDS,
  ELITE_BASE_CHANCE,
  ELITE_CHANCE_PER_REALM,
  ELITE_CHANCE_PER_WAVE,
  ELITE_MAX_CHANCE,
  ELITE_MIN_WAVE,
  ELITE_RELIC_KILLS_REQUIRED,
  FEVER_COMBO_THRESHOLD,
  MAX_ELITE_RELIC_CHESTS_PER_REALM,
  PALETTE,
  PLAYER_AUTO_AIM_RANGE,
  REROLLS_PER_REALM,
  UPGRADE_CATALOG,
  UPGRADE_LUCK_PER_LEVEL,
  UPGRADE_RARITY_WEIGHTS,
  type UpgradeMeta,
} from './constants';
import { InputController } from './input';
import {
  getShrineBonuses,
  loadMetaProgress,
  purchaseShrineBlessing,
  recordCompletedRun,
} from './meta';
import {
  BIOME_APEX_EVOLUTIONS,
  RELIC_MAP,
  getBiomeUpgradesFor,
  rollRelicOptions,
  type BiomeUpgradeMeta,
} from './relics';
import { ArenaScene } from './scene';
import type {
  BiomeId,
  BossHudState,
  EliteAffix,
  EnemyKind,
  GamePhase,
  MetaProgress,
  RelicId,
  RunSummary,
  ShrineBlessingId,
  UpgradeId,
  UpgradeOption,
} from './types';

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
  private readonly portal: RealmPortal;
  private readonly arenaEvents: ArenaEventManager;
  private readonly hud: HudController;
  private readonly showcase: CharacterShowcase;

  private arenaEnv: ArenaPlayerModifiers = {
    windX: 0,
    windZ: 0,
    speedMult: 1,
    frictionMult: 1,
    fireRateMult: 1,
    damageMult: 1,
    dashRechargeMult: 1,
    fogFactor: 1,
    eventBanner: null,
    eventUrgent: false,
    zoneBadge: null,
    zoneDanger: false,
  };

  private runBiomeOrder: BiomeConfig[] = createShuffledBiomeOrder();
  private manualStartBiome: BiomeId | null = null;
  private currentBiome: BiomeConfig = this.runBiomeOrder[0];
  private biomeStageIndex = 0;
  private hasStartedOnce = false;
  private clearedBiomes: BiomeId[] = [];
  private wave10BossSpawned = false;
  private wave10BossDefeated = false;
  private healingZoneCharge = 0;
  private volcanicKillCounter = 0;

  private phase: GamePhase = 'start';
  private rafId = 0;
  private lastTimestamp = 0;
  private tabPaused = false;
  private hitstopTimer = 0;

  private elapsedSeconds = 0;
  private totalRunSeconds = 0;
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
  private unlockedBiomeApex = false;
  private totalRunKills = 0;
  private runBossesSlain = 0;
  private runRealmsCleared = 0;
  private runPeakCombo = 0;
  private lastEssenceEarned = 0;
  private runRecorded = false;
  private ascensionCycle = 1;
  private metaProgress: MetaProgress;
  private elitesSlainInRealm = 0;
  private eliteRelicChestsThisRealm = 0;

  // Level-up modal: per-realm Reroll / Banish charges and the visible hand
  private rerollsLeft = REROLLS_PER_REALM;
  private banishesLeft = BANISHES_PER_REALM;
  private readonly banishedUpgrades = new Set<UpgradeId>();
  private currentUpgradeOptions: UpgradeOption[] = [];

  private spawnTimer = 0.8;
  private fireTimer = 0;
  private playerInBeacon = false;

  constructor(
    canvas: HTMLCanvasElement,
    joystickBase: HTMLElement,
    joystickKnob: HTMLElement,
  ) {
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
    this.portal = new RealmPortal(this.arena.scene);
    this.arenaEvents = new ArenaEventManager(this.arena.scene);
    this.showcase = new CharacterShowcase();
    this.bestScore = this.loadBestScore();
    this.clearedBiomes = loadClearedBiomes();
    this.metaProgress = loadMetaProgress();
    this.player.setShrineBonuses(getShrineBonuses(this.metaProgress));

    // Boot directly onto the randomly rolled starting biome backdrop
    this.applyBiome(this.currentBiome, false);
    this.player.reset();
    this.player.setBiome(this.currentBiome);
    this.arena.snapCameraTo(0, 0);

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
      onEnterEndless: () => {
        this.audio.unlock();
        this.enterEndlessAscension();
      },
      onPurchaseBlessing: (id) => {
        this.audio.unlock();
        this.handlePurchaseBlessing(id);
      },
      onPauseToggle: () => this.togglePause(),
      onReturnToMenu: () => this.returnToMainMenu(),
      onMuteToggle: () => {
        this.audio.toggleMute();
        this.syncHud();
      },
      onOpenShowcase: () => {
        this.audio.unlock();
        this.showcase.open(0, this.currentBiome.id);
      },
      onSelectUpgrade: (id) => this.applyUpgradeAndResume(id),
      onSelectRelic: (id) => this.applyRelicAndResume(id),
      onRerollUpgrades: () => this.rerollUpgradeOptions(),
      onBanishUpgrade: (id) => this.banishUpgradeOption(id),
      onDash: () => this.input.requestDash(),
      onSelectBiome: (id) => this.selectBiome(id),
      onAdvanceBiome: () => this.advanceToNextBiome(),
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
    this.audio.dispose();
    this.input.dispose();
    this.hud.dispose();
    this.showcase.dispose();
    this.arenaEvents.dispose();
    this.pickups.dispose();
    this.portal.dispose();
    this.player.dispose();
    this.arena.dispose();
  }

  private getNextRunBiome(): BiomeConfig | null {
    return this.runBiomeOrder[this.biomeStageIndex + 1] ?? null;
  }

  private rollFreshBiomeOrder(avoidFirstId?: BiomeId): BiomeConfig[] {
    const order = createShuffledBiomeOrder(this.manualStartBiome);
    if (!this.manualStartBiome && avoidFirstId && order[0].id === avoidFirstId) {
      const swapIdx = 1 + Math.floor(Math.random() * (order.length - 1));
      const tmp = order[0];
      order[0] = order[swapIdx];
      order[swapIdx] = tmp;
    }
    return order;
  }

  private selectBiome(id: BiomeId | null): void {
    this.manualStartBiome = id;
    this.runBiomeOrder = this.rollFreshBiomeOrder(
      id === null ? this.currentBiome.id : undefined,
    );
    const config = this.runBiomeOrder[0];
    this.currentBiome = config;
    this.biomeStageIndex = 0;
    this.hasStartedOnce = false;

    if (this.phase === 'start') {
      this.applyBiome(config, false);
      this.player.reset();
      this.player.setBiome(config);
      this.arena.snapCameraTo(0, 0);
      this.syncHud();
    }
  }

  private returnToMainMenu(): void {
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.saveBestScore(this.bestScore);
    }
    this.hud.hideUpgradeModal();
    this.input.setEnabled(false);
    this.phase = 'start';
    this.biomeStageIndex = 0;
    this.manualStartBiome = null;
    this.runBiomeOrder = this.rollFreshBiomeOrder(this.currentBiome.id);
    this.currentBiome = this.runBiomeOrder[0];
    this.hasStartedOnce = false;

    this.applyBiome(this.currentBiome, false);
    this.player.reset();
    this.player.setBiome(this.currentBiome);
    this.arena.snapCameraTo(0, 0);
    this.syncHud();
  }

  private applyBiome(config: BiomeConfig, carryOverBuild: boolean): void {
    this.currentBiome = config;
    setActiveArenaLayout(config.layout);
    this.arena.loadBiome(config);
    this.arenaEvents.setBiome(config);
    this.arenaEnv = {
      windX: 0,
      windZ: 0,
      speedMult: 1,
      frictionMult: 1,
      fireRateMult: 1,
      damageMult: 1,
      dashRechargeMult: 1,
      fogFactor: 1,
      eventBanner: null,
      eventUrgent: false,
      zoneBadge: null,
      zoneDanger: false,
    };
    this.beacon.setBiomeTheme(config.atmosphere.beaconColor);
    this.interactables.setBiome(config);
    this.enemies.setBiome(
      config.id,
      this.biomeStageIndex,
      this.ascensionCycle,
    );
    if (carryOverBuild) {
      this.player.carryOverRankAndSwapBiome(config);
    } else {
      this.player.setBiome(config);
    }

    this.enemies.reset();
    this.projectiles.reset();
    this.pickups.reset();
    this.beacon.reset();
    this.portal.reset();

    this.wave10BossSpawned = false;
    this.wave10BossDefeated = false;
    this.healingZoneCharge = 0;
    this.volcanicKillCounter = 0;
    this.elitesSlainInRealm = 0;
    this.eliteRelicChestsThisRealm = 0;
    this.wave = 1;
    this.elapsedSeconds = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.feverActive = false;
    this.spawnTimer = 0.8;
    this.fireTimer = 0.2;
    this.hitstopTimer = 0;
    this.playerInBeacon = false;
  }

  private handlePurchaseBlessing(id: ShrineBlessingId): void {
    const result = purchaseShrineBlessing(this.metaProgress, id);
    if (!result.purchased) return;
    this.metaProgress = result.updated;
    this.player.setShrineBonuses(getShrineBonuses(this.metaProgress));
    this.audio.playLevelUp();
    this.syncHud();
  }

  private recordRunProgressIfNeeded(): void {
    if (this.runRecorded) return;
    this.runRecorded = true;
    const { updated, essenceEarned } = recordCompletedRun(
      this.metaProgress,
      {
        kills: this.totalRunKills,
        bossesSlain: this.runBossesSlain,
        realmsCleared: this.runRealmsCleared,
        peakCombo: this.runPeakCombo,
        ascensionCycle: this.ascensionCycle,
      },
      this.score,
    );
    this.metaProgress = updated;
    this.lastEssenceEarned = essenceEarned;
  }

  private getCurrentRunSummary(): RunSummary {
    return {
      kills: this.totalRunKills,
      bossesSlain: this.runBossesSlain,
      realmsCleared: this.runRealmsCleared,
      peakCombo: this.runPeakCombo,
      ascensionCycle: this.ascensionCycle,
      essenceEarned: this.lastEssenceEarned,
    };
  }

  private enterEndlessAscension(): void {
    if (this.phase !== 'victory') return;
    this.ascensionCycle += 1;
    this.runRecorded = false;
    this.lastEssenceEarned = 0;
    this.biomeStageIndex = 0;
    this.runBiomeOrder = this.rollFreshBiomeOrder(this.currentBiome.id);
    const next = this.runBiomeOrder[0];

    this.level = 1;
    this.xp = 0;
    this.xpToNext = 45;
    this.pendingUpgrades = 0;
    this.unlockedSolarRain = false;
    this.unlockedBlazingChakrams = false;
    this.unlockedBiomeApex = false;
    this.resetUpgradeModalCharges();

    this.applyBiome(next, true);
    this.phase = 'playing';
    this.input.setEnabled(true);
    this.lastTimestamp = performance.now();
    this.arena.snapCameraTo(0, 0);
    this.hud.showWaveToast(
      `ENDLESS ASCENSION ${this.ascensionCycle} • ${next.name.toUpperCase()}!`,
      true,
    );
    this.audio.playPortalOpen();
    this.syncHud();
  }

  private advanceToNextBiome(): void {
    if (this.phase !== 'biomeClear') return;
    const next = this.getNextRunBiome();
    if (!next) {
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        this.saveBestScore(this.bestScore);
      }
      this.recordRunProgressIfNeeded();
      this.phase = 'victory';
      this.input.setEnabled(false);
      this.syncHud();
      return;
    }

    // Cross-realm carryover: keep top 3 universal upgrades (Lv.2), all Relics,
    // +1 permanent Max HP, and Realm Mastery stacks while crafting the new biome's kit!
    this.biomeStageIndex += 1;
    this.level = 1;
    this.xp = 0;
    this.xpToNext = 45;
    this.pendingUpgrades = 0;
    this.unlockedSolarRain = false;
    this.unlockedBlazingChakrams = false;
    this.unlockedBiomeApex = false;
    this.resetUpgradeModalCharges();

    this.applyBiome(next, true);
    this.phase = 'playing';
    this.input.setEnabled(true);
    this.lastTimestamp = performance.now();
    this.arena.snapCameraTo(0, 0);
    this.hud.showWaveToast(
      `${next.name.toUpperCase()} • TOP 3 UPGRADES & RELICS CARRIED!`,
      false,
    );
    this.audio.playWave(false);
    this.syncHud();
  }

  private startRun(): void {
    // Re-shuffle on restarts so every run rotates to a fresh starting biome & 6-realm order;
    // on the first Enter Arena click from the start screen, keep the freshly rolled preview biome.
    if (this.hasStartedOnce) {
      this.runBiomeOrder = this.rollFreshBiomeOrder(this.currentBiome.id);
    } else if (this.manualStartBiome) {
      this.runBiomeOrder = createShuffledBiomeOrder(this.manualStartBiome);
    }
    this.hasStartedOnce = true;
    this.ascensionCycle = 1;
    this.biomeStageIndex = 0;
    this.currentBiome = this.runBiomeOrder[0];

    this.player.setShrineBonuses(getShrineBonuses(this.metaProgress));
    this.applyBiome(this.currentBiome, false);
    this.player.reset();
    this.player.setBiome(this.currentBiome);

    this.volcanicKillCounter = 0;
    this.totalRunKills = 0;
    this.runBossesSlain = 0;
    this.runRealmsCleared = 0;
    this.runPeakCombo = 0;
    this.lastEssenceEarned = 0;
    this.runRecorded = false;
    this.elitesSlainInRealm = 0;
    this.eliteRelicChestsThisRealm = 0;
    this.totalRunSeconds = 0;
    this.score = 0;
    this.level = 1;
    this.xp = 0;
    this.xpToNext = 45;
    this.pendingUpgrades = 0;
    this.unlockedSolarRain = false;
    this.unlockedBlazingChakrams = false;
    this.unlockedBiomeApex = false;
    this.resetUpgradeModalCharges();

    this.phase = 'playing';
    this.input.setEnabled(true);
    this.lastTimestamp = performance.now();
    this.arena.snapCameraTo(0, 0);
    this.hud.showWaveToast(
      `${this.currentBiome.name.toUpperCase()} • REALM 1/${this.runBiomeOrder.length}`,
      false,
    );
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

    // Check newly unlocked weapon & biome apex evolutions!
    if (!this.unlockedSolarRain && this.player.hasSolarRain()) {
      this.unlockedSolarRain = true;
      this.audio.playBeaconBurst();
      this.arena.addShake(0.32);
      this.hud.showWaveToast(
        `EVOLVED: ${this.currentBiome.kitSummary.evolutionA.name.toUpperCase()}!`,
        true,
      );
    } else if (
      !this.unlockedBlazingChakrams &&
      this.player.hasBlazingChakrams()
    ) {
      this.unlockedBlazingChakrams = true;
      this.audio.playBeaconBurst();
      this.arena.addShake(0.32);
      this.hud.showWaveToast(
        `EVOLVED: ${this.currentBiome.kitSummary.evolutionB.name.toUpperCase()}!`,
        true,
      );
    } else if (!this.unlockedBiomeApex && this.player.hasBiomeApex()) {
      this.unlockedBiomeApex = true;
      this.audio.playBeaconBurst();
      this.arena.addShake(0.38);
      const apex = BIOME_APEX_EVOLUTIONS[this.currentBiome.id];
      this.hud.showWaveToast(`APEX EVOLUTION: ${apex.name.toUpperCase()}!`, true);
    }

    // If a Relic Chest queued another pick, present it immediately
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

  private openRelicModal(): void {
    const options = rollRelicOptions(this.player.relics, 3);
    if (options.length === 0) {
      // All 10 relics owned — fall back cleanly to a single bonus upgrade pick
      this.openUpgradeModal();
      return;
    }
    this.audio.playLevelUp();
    this.arena.addShake(0.24);
    this.phase = 'levelup';
    this.input.setEnabled(false);
    this.hud.showRelicModal(
      options,
      this.player.upgrades,
      this.player.getEvolutions(),
      this.player.getRelics(),
    );
    this.syncHud();
  }

  private applyRelicAndResume(id: RelicId): void {
    this.player.addRelic(id);
    const meta = RELIC_MAP[id];
    this.audio.playBeaconBurst();
    this.arena.addShake(0.28);
    this.hud.showWaveToast(`RELIC: ${meta.name.toUpperCase()}!`, true);
    this.spawnWorldPopup(
      this.player.position.x,
      1.9,
      this.player.position.z,
      `${meta.icon} ${meta.name.toUpperCase()}`,
      'gold',
    );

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
    this.currentUpgradeOptions = this.rollUpgradeOptions(3, new Set());
    this.presentUpgradeOptions();
    this.syncHud();
  }

  private presentUpgradeOptions(): void {
    this.hud.showUpgradeModal(
      this.currentUpgradeOptions,
      this.player.upgrades,
      this.player.getEvolutions(),
      { rerollsLeft: this.rerollsLeft, banishesLeft: this.banishesLeft },
      this.player.getRelics(),
    );
  }

  private resetUpgradeModalCharges(): void {
    const shrine = getShrineBonuses(this.metaProgress);
    this.rerollsLeft = REROLLS_PER_REALM + shrine.extraRerolls;
    this.banishesLeft = BANISHES_PER_REALM;
    this.banishedUpgrades.clear();
    this.currentUpgradeOptions = [];
  }

  private getActiveUpgradeCatalog(): Array<UpgradeMeta | BiomeUpgradeMeta> {
    return [...UPGRADE_CATALOG, ...getBiomeUpgradesFor(this.currentBiome.id)];
  }

  /** Relative roll weight: rarity weight + per-level luck, with a gentle boost for biome cards. */
  private getUpgradeWeight(meta: UpgradeMeta | BiomeUpgradeMeta): number {
    const base = UPGRADE_RARITY_WEIGHTS[meta.rarity];
    const biomeBoost = 'biomeTag' in meta ? 1.3 : 1;
    if (meta.rarity === 'common') return base * biomeBoost;
    const luck = 1 + (this.level - 1) * UPGRADE_LUCK_PER_LEVEL;
    return base * Math.min(2, luck) * biomeBoost;
  }

  /**
   * Weighted sampling without replacement. Includes both universal cards and
   * the current biome's 2 signature upgrades; skips maxed and banished cards.
   */
  private rollUpgradeOptions(
    count: number,
    exclude: Set<UpgradeId>,
  ): UpgradeOption[] {
    const catalog = this.getActiveUpgradeCatalog();
    const available = catalog.filter(
      (meta) =>
        this.player.upgrades[meta.id] < meta.maxLevel &&
        !this.banishedUpgrades.has(meta.id),
    );
    let pool = available.filter((meta) => !exclude.has(meta.id));
    if (pool.length < count) {
      pool = available.length > 0 ? [...available] : [...catalog];
    }

    const picked: Array<UpgradeMeta | BiomeUpgradeMeta> = [];
    while (picked.length < count && pool.length > 0) {
      const total = pool.reduce((sum, m) => sum + this.getUpgradeWeight(m), 0);
      let r = Math.random() * total;
      let idx = 0;
      for (; idx < pool.length - 1; idx++) {
        r -= this.getUpgradeWeight(pool[idx]);
        if (r <= 0) break;
      }
      picked.push(pool[idx]);
      pool.splice(idx, 1);
    }

    return picked.map((meta) => this.toUpgradeOption(meta));
  }

  private toUpgradeOption(meta: UpgradeMeta | BiomeUpgradeMeta): UpgradeOption {
    const override = this.currentBiome.upgradeOverrides[meta.id];
    return {
      id: meta.id,
      title: override?.title ?? meta.title,
      description: override?.description ?? meta.description,
      icon: override?.icon ?? meta.icon,
      accent: meta.accent,
      rarity: meta.rarity,
      level: this.player.upgrades[meta.id],
      maxLevel: meta.maxLevel,
      biomeTag: 'biomeTag' in meta ? meta.biomeTag : undefined,
    };
  }

  private rerollUpgradeOptions(): void {
    if (this.phase !== 'levelup' || this.rerollsLeft <= 0) return;
    this.rerollsLeft -= 1;
    const shown = new Set(this.currentUpgradeOptions.map((o) => o.id));
    this.currentUpgradeOptions = this.rollUpgradeOptions(3, shown);
    this.audio.playPickup(false);
    this.presentUpgradeOptions();
  }

  private banishUpgradeOption(id: UpgradeId): void {
    if (this.phase !== 'levelup' || this.banishesLeft <= 0) return;
    const index = this.currentUpgradeOptions.findIndex((o) => o.id === id);
    if (index === -1) return;
    this.banishesLeft -= 1;
    this.banishedUpgrades.add(id);
    const shown = new Set(this.currentUpgradeOptions.map((o) => o.id));
    const replacement = this.rollUpgradeOptions(1, shown)[0];
    if (replacement && !shown.has(replacement.id)) {
      this.currentUpgradeOptions[index] = replacement;
    } else {
      this.currentUpgradeOptions.splice(index, 1);
    }
    this.audio.playHit();
    this.presentUpgradeOptions();
  }

  private rollEliteAffix(kind: EnemyKind): EliteAffix | null {
    if (kind === 'warlord' || this.wave < ELITE_MIN_WAVE) return null;
    const chance = Math.min(
      ELITE_MAX_CHANCE,
      ELITE_BASE_CHANCE +
        (this.wave - ELITE_MIN_WAVE) * ELITE_CHANCE_PER_WAVE +
        this.biomeStageIndex * ELITE_CHANCE_PER_REALM,
    );
    if (Math.random() >= chance) return null;
    return ELITE_AFFIX_IDS[Math.floor(Math.random() * ELITE_AFFIX_IDS.length)];
  }

  /** Computes enemy-conditional bonus damage (Permafrost Execution + Executioner's Seal). */
  private getTargetDamageBonus(enemy: EnemyEntity): number {
    let mult = 1;
    if (enemy.chillTimer > 0 && this.player.upgrades.tundraFrostbite > 0) {
      mult *= 1 + this.player.upgrades.tundraFrostbite * 0.25;
    }
    if (
      this.player.hasRelic('executionerSeal') &&
      enemy.hp / Math.max(1, enemy.maxHp) <= 0.35
    ) {
      mult *= 1.6;
    }
    return mult;
  }

  /** Applies the player's damage multiplier (Power + Mastery + Relics + Zone + Target). */
  private damageEnemyScaled(
    enemy: EnemyEntity,
    baseDamage: number,
    knockbackX = 0,
    knockbackZ = 0,
  ): boolean {
    return this.enemies.damageEnemy(
      enemy,
      baseDamage *
        this.player.getDamageMultiplier(this.arenaEnv.damageMult) *
        this.getTargetDamageBonus(enemy),
      knockbackX,
      knockbackZ,
    );
  }

  private handleEliteKills(): void {
    const kills = this.enemies.drainEliteKills();
    for (const kill of kills) {
      this.elitesSlainInRealm += 1;
      const meta = ELITE_AFFIXES[kill.affix];
      this.spawnWorldPopup(kill.x, 2.0, kill.z, `${meta.label} ELITE SLAIN!`, 'gold');
      this.arena.addShake(0.2);
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2 + Math.random() * 0.5;
        this.pickups.spawnShard(
          kill.x + Math.cos(a) * 1.2,
          kill.z + Math.sin(a) * 1.2,
          10,
          true,
        );
      }
      if (
        this.eliteRelicChestsThisRealm < MAX_ELITE_RELIC_CHESTS_PER_REALM &&
        this.elitesSlainInRealm >= ELITE_RELIC_KILLS_REQUIRED
      ) {
        this.eliteRelicChestsThisRealm += 1;
        this.interactables.spawnRelicChest(kill.x, kill.z);
        this.hud.showWaveToast('ELITE RELIC CHEST DROPPED!', true);
      }
    }
  }

  private endRun(): void {
    this.phase = 'gameover';
    this.input.setEnabled(false);
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.saveBestScore(this.bestScore);
    }
    this.recordRunProgressIfNeeded();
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
    this.totalRunSeconds += dt;

    // Combo decay timer
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer <= 0) {
        this.comboCount = 0;
        this.feverActive = false;
      }
    }

    // Escalate waves 1–10 every 20 seconds, locking on Wave 10 for the Biome Lord
    const nextWave = Math.min(10, 1 + Math.floor(this.elapsedSeconds / 20));
    if (nextWave > this.wave) {
      this.wave = nextWave;
      if (this.wave === 10 && !this.wave10BossSpawned) {
        this.wave10BossSpawned = true;
        this.hud.showWaveToast(
          `FINAL WAVE 10 • ${this.currentBiome.bossName.toUpperCase()}!`,
          true,
        );
        this.audio.playWave(true);
        this.enemies.queueSpawn(
          'warlord',
          this.wave,
          this.player.position.x,
          this.player.position.z,
          'gate',
          (gateIdx, dur) => this.arena.pulseGate(gateIdx, dur),
          true,
        );
      } else if (this.wave === 5) {
        this.hud.showWaveToast(
          `${this.currentBiome.bossName.toUpperCase()} • WAVE 5`,
          true,
        );
        this.audio.playWave(true);
        this.enemies.queueSpawn(
          'warlord',
          this.wave,
          this.player.position.x,
          this.player.position.z,
          'gate',
          (gateIdx, dur) => this.arena.pulseGate(gateIdx, dur),
          false,
        );
      } else {
        this.hud.showWaveToast(`WAVE ${this.wave}/10`, false);
        this.audio.playWave(false);
      }
    }

    // Sprint 2: Dynamic per-biome wave events, tactical hazard zones & Waves 8-10 shrink
    this.arenaEnv = this.arenaEvents.update(
      dt,
      this.wave,
      this.portal.active,
      this.player.position.x,
      this.player.position.z,
      this.player.radius,
      this.player.isDashInvulnerable(),
      this.enemies.enemies,
      {
        onEventTelegraph: (toast) => {
          this.hud.showWaveToast(toast, true);
          this.audio.playArenaEventWarning();
        },
        onEventStart: () => {
          this.arena.addShake(0.2);
        },
        onShrinkStart: (toast) => {
          this.hud.showWaveToast(toast, true);
          this.audio.playArenaEventWarning();
          this.arena.addShake(0.26);
        },
        onPlayerHazardHit: (dx, dz, label) => {
          this.spawnWorldPopup(
            this.player.position.x,
            1.8,
            this.player.position.z,
            label,
            'crit',
          );
          this.applyPlayerDamage(dx, dz);
        },
        onEnemyHazardHit: (enemy, damage, kbX, kbZ, ringColor) => {
          const ex = enemy.x;
          const ez = enemy.z;
          const kind = enemy.kind;
          const score = enemy.score;
          const xp = enemy.xp;
          const isRealmBoss = enemy.isRealmBoss;
          this.enemies.spawnImpactRing(ex, ez, ringColor, enemy.radius * 1.5);
          const killed = this.damageEnemyScaled(enemy, damage, kbX, kbZ);
          if (killed) {
            this.handleEnemyKilled(ex, ez, kind, score, xp, isRealmBoss);
          }
        },
        onApplyVenom: (enemy, duration) => {
          this.enemies.applyVenom(enemy, duration);
        },
        onApplyChill: (enemy, duration) => {
          this.enemies.applyChill(enemy, duration);
        },
        onSpawnLavaPool: (x, z, radius, duration) => {
          this.projectiles.spawnLavaPool(x, z, radius, duration);
        },
        onImpactEffect: (x, z, color, radius, shake) => {
          this.enemies.spawnImpactRing(x, z, color, radius);
          this.arena.addShake(shake);
          this.audio.playMeteorImpact();
        },
      },
    );
    this.arena.setFogVisibilityFactor(this.arenaEnv.fogFactor);
    if (this.phase !== 'playing') {
      return;
    }

    const moveInput = this.input.getVector();
    const dashLaunchX = this.player.position.x;
    const dashLaunchZ = this.player.position.z;
    if (this.input.consumeDash() && this.player.tryDash(moveInput)) {
      this.audio.playDash();
      this.arena.addShake(0.08);
      this.triggerDashLaunchEffects(dashLaunchX, dashLaunchZ);
    }
    this.player.update(moveInput, dt, this.arenaEnv);

    if (
      this.player.consumeDashArrival() &&
      this.player.hasRelic('cinderGreaves')
    ) {
      const px = this.player.position.x;
      const pz = this.player.position.z;
      this.enemies.spawnImpactRing(px, pz, 0xff7043, 4.4);
      this.arena.addShake(0.18);
      this.triggerRadialShockwave(px, pz, 4.4, 2.4);
    }

    // 3D Wave 10 Realm Transition Portal check
    if (this.portal.active) {
      const entered = this.portal.update(
        this.player.position.x,
        this.player.position.z,
        this.player.radius,
        dt,
      );
      if (entered) {
        this.portal.reset();
        this.input.setEnabled(false);
        this.audio.playPortalEnter();
        if (this.score > this.bestScore) {
          this.bestScore = this.score;
          this.saveBestScore(this.bestScore);
        }
        const hasNextRealm = this.getNextRunBiome() !== null;
        if (!hasNextRealm) {
          this.recordRunProgressIfNeeded();
        }
        this.phase = hasNextRealm ? 'biomeClear' : 'victory';
        this.syncHud();
        return;
      }
    }

    // Realm Beacon update & full-charge shockwave (stays inside shrinking ring)
    const beaconResult = this.beacon.update(
      this.player.position.x,
      this.player.position.z,
      dt,
      this.arenaEvents.getSafeRadius(),
      this.player.hasRelic('beaconHeart') ? 1.6 : 1,
    );
    this.playerInBeacon = beaconResult.playerInside;
    if (beaconResult.justCharged) {
      this.triggerBeaconShockwave();
    }

    // Periodic Nova / Glacial Ring / Spore Burst / Cyclone Pulse / Caldera Nova / Tidal Surge pulse
    const nova = this.player.updateNovaReady(dt);
    if (nova) {
      if (nova.kind === 'frost') {
        this.enemies.chillEnemiesInRadius(
          this.player.position.x,
          this.player.position.z,
          nova.radius,
          3.0,
        );
      } else if (nova.kind === 'venom') {
        this.enemies.venomEnemiesInRadius(
          this.player.position.x,
          this.player.position.z,
          nova.radius,
          3.4,
        );
        this.enemies.spawnImpactRing(
          this.player.position.x,
          this.player.position.z,
          0x46c992,
          nova.radius,
        );
      } else if (nova.kind === 'lightning') {
        this.enemies.spawnImpactRing(
          this.player.position.x,
          this.player.position.z,
          0x6ec8ff,
          nova.radius,
        );
        const arcTargets = this.enemies.findNearbyExcluding(
          this.player.position.x,
          this.player.position.z,
          nova.radius,
          new Set<number>(),
          4,
        );
        for (const arcTarget of arcTargets) {
          this.projectiles.spawnLightningArc(
            this.player.position.x,
            this.player.position.z,
            arcTarget.x,
            arcTarget.z,
          );
        }
      } else if (nova.kind === 'magma') {
        this.enemies.spawnImpactRing(
          this.player.position.x,
          this.player.position.z,
          0xff6b3d,
          nova.radius,
        );
        this.projectiles.spawnLavaPool(
          this.player.position.x,
          this.player.position.z,
          Math.min(3.4, nova.radius * 0.55),
          3.0,
        );
      }
      if (nova.damage > 0) {
        this.triggerRadialShockwave(
          this.player.position.x,
          this.player.position.z,
          nova.radius,
          nova.damage,
        );
      } else {
        const rSq = nova.radius * nova.radius;
        for (const enemy of this.enemies.enemies) {
          const edx = enemy.x - this.player.position.x;
          const edz = enemy.z - this.player.position.z;
          const dSq = edx * edx + edz * edz;
          if (dSq <= rSq) {
            const dist = Math.sqrt(dSq) || 1;
            enemy.vx += (edx / dist) * 6.5;
            enemy.vz += (edz / dist) * 6.5;
          }
        }
      }
      this.audio.playBeaconBurst();
      this.arena.addShake(0.22);
    }

    // Alpine Valley Zephyr Gust Barrier — periodic Cyclone Deflect Pulse
    const zephyr = this.player.updateZephyrDeflect(dt);
    if (zephyr) {
      const px = this.player.position.x;
      const pz = this.player.position.z;
      const rSq = zephyr.radius * zephyr.radius;
      let deflectedCount = 0;

      for (let i = this.enemies.enemyProjectiles.length - 1; i >= 0; i--) {
        const ep = this.enemies.enemyProjectiles[i];
        const dx = ep.x - px;
        const dz = ep.z - pz;
        const hitR = zephyr.radius + ep.radius;
        if (dx * dx + dz * dz <= hitR * hitR) {
          this.enemies.spawnImpactRing(ep.x, ep.z, 0x7ae2ff, 1.45);
          this.enemies.removeEnemyProjectileAt(i);
          deflectedCount += 1;
        }
      }

      if (deflectedCount > 0) {
        this.spawnWorldPopup(px, 1.85, pz, 'GUST DEFLECT!', 'gold');
      }

      for (let i = this.enemies.enemies.length - 1; i >= 0; i--) {
        const enemy = this.enemies.enemies[i];
        const dx = enemy.x - px;
        const dz = enemy.z - pz;
        const dSq = dx * dx + dz * dz;
        if (dSq <= rSq) {
          const dist = Math.sqrt(dSq) || 1;
          const ex = enemy.x;
          const ez = enemy.z;
          const kind = enemy.kind;
          const score = enemy.score;
          const xp = enemy.xp;
          const isRealmBoss = enemy.isRealmBoss;
          const killed = this.damageEnemyScaled(
            enemy,
            1,
            (dx / dist) * zephyr.pushForce,
            (dz / dist) * zephyr.pushForce,
          );
          if (killed) {
            this.handleEnemyKilled(ex, ez, kind, score, xp, isRealmBoss);
          }
        }
      }

      this.audio.playBeaconBurst();
      this.arena.addShake(0.18);
    }

    // Volcanic Eruption Scorching Cinder Aura — periodic molten scorch pulse
    const cinder = this.player.updateCinderAura(dt);
    if (cinder) {
      const px = this.player.position.x;
      const pz = this.player.position.z;
      const rSq = cinder.radius * cinder.radius;
      this.enemies.spawnImpactRing(px, pz, 0xff6b3d, cinder.radius);

      for (let i = this.enemies.enemies.length - 1; i >= 0; i--) {
        if (i >= this.enemies.enemies.length) continue;
        const enemy = this.enemies.enemies[i];
        const dx = enemy.x - px;
        const dz = enemy.z - pz;
        const dSq = dx * dx + dz * dz;
        if (dSq <= rSq) {
          const dist = Math.sqrt(dSq) || 1;
          const ex = enemy.x;
          const ez = enemy.z;
          const kind = enemy.kind;
          const score = enemy.score;
          const xp = enemy.xp;
          const isRealmBoss = enemy.isRealmBoss;
          const killed = this.damageEnemyScaled(
            enemy,
            cinder.damage,
            (dx / dist) * 4.2,
            (dz / dist) * 4.2,
          );
          if (killed) {
            this.handleEnemyKilled(ex, ez, kind, score, xp, isRealmBoss);
          }
        }
      }
    }

    // Waterworld Whirlpool Sea Mines
    const mineBlasts = this.player.updateWhirlpoolMines(
      dt,
      this.enemies.enemies,
    );
    for (const blast of mineBlasts) {
      this.audio.playBeaconBurst();
      this.arena.addShake(0.28);
      this.enemies.spawnImpactRing(blast.x, blast.z, 0x4ae8dc, blast.radius);
      this.triggerRadialShockwave(
        blast.x,
        blast.z,
        blast.radius,
        blast.damage,
      );
      this.spawnWorldPopup(blast.x, 1.7, blast.z, 'MAELSTROM!', 'gold');
    }

    // Telegraphed wave-scaled enemy spawning (paced down during Wave 10 Boss Lock)
    const bossFightLock = this.wave10BossSpawned && !this.wave10BossDefeated;
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      const maxEnemies = this.portal.active
        ? 8
        : bossFightLock
          ? 18
          : 14 + this.wave * 4;
      if (this.enemies.getActiveAndPendingCount() < maxEnemies) {
        const batch = bossFightLock || this.portal.active ? 1 : this.wave >= 5 ? 2 : 1;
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
            false,
            this.rollEliteAffix(kind),
          );
        }
      }
      const baseInterval = Math.max(
        0.42,
        (1.7 - (this.wave - 1) * 0.11) * Math.pow(0.92, this.biomeStageIndex),
      );
      const beaconAdjusted = this.beacon.active
        ? baseInterval * 0.82
        : baseInterval;
      this.spawnTimer = this.portal.active
        ? beaconAdjusted * 1.8
        : bossFightLock
          ? beaconAdjusted * 1.45
          : beaconAdjusted;
    }

    // Auto-aim target reticle, independent upper-body/swivel aim & biome auto-fire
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
      this.projectiles.fireBiomeVolley({
        style: this.currentBiome.attackStyle,
        originX: this.player.position.x,
        originZ: this.player.position.z,
        targetX: target.x,
        targetZ: target.z,
        facingAngle: this.player.getFacingAngle(),
        count: this.player.getProjectileCount(),
        pierceCount: this.player.getPierceCount(),
        evolved: this.player.hasSolarRain(),
        nearbyEnemies: this.enemies.findEnemiesInRange(
          this.player.position.x,
          this.player.position.z,
          PLAYER_AUTO_AIM_RANGE,
        ),
        bonusRicochets: this.player.upgrades.rainforestThorns,
        bonusChainTargets: this.player.upgrades.alpineOverload,
        bonusSplashScale: 1 + this.player.upgrades.waterworldBroadside * 0.2,
      });
      this.audio.playBiomeShoot(
        this.currentBiome.attackStyle,
        this.playerInBeacon || this.feverActive,
      );
      this.fireTimer = this.player.getFireInterval(
        this.playerInBeacon,
        this.feverActive,
        this.arenaEnv.fireRateMult,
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
        getEnvModifier: (ex, ez) =>
          this.arenaEvents.getEnemyEnvModifier(ex, ez),
        onAcolyteFire: () => this.audio.playSniperFire(),
        onEliteMaterialize: (ex, ez, affix) => {
          this.spawnWorldPopup(ex, 2.4, ez, `${ELITE_AFFIXES[affix].label} ELITE`, 'crit');
        },
        onVolatileDetonate: (bx, bz, radius) => {
          this.arena.addShake(0.4);
          this.audio.playKill(true);
          // Volatile blasts hurt everything nearby, enemies included
          this.triggerRadialShockwave(bx, bz, radius, 2);
          const dx = this.player.position.x - bx;
          const dz = this.player.position.z - bz;
          const hitR = radius + this.player.radius * 0.5;
          if (dx * dx + dz * dz <= hitR * hitR) {
            this.applyPlayerDamage(dx, dz);
          }
        },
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
          this.arena.addShake(0.42);
          this.hud.showWaveToast(
            `${this.currentBiome.bossName.toUpperCase()} — PHASE II ENRAGED!`,
            true,
          );
          this.spawnWorldPopup(sx, 2.8, sz, 'PHASE II!', 'gold');
          this.enemies.queuePackAt('jackal', this.wave, sx, sz, 3);
        },
        onBossVortexPull: (bx, bz, stepDt) => {
          const dx = bx - this.player.position.x;
          const dz = bz - this.player.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 1.8 && dist < 15.5) {
            const pullSpeed = 4.2 * (1 - dist / 16.5);
            this.player.applyExternalPull(
              (dx / dist) * pullSpeed * stepDt,
              (dz / dist) * pullSpeed * stepDt,
            );
          }
        },
        onBossVolley: (_biomeId, phase2) => {
          this.audio.playSniperFire();
          this.arena.addShake(phase2 ? 0.38 : 0.24);
        },
        onVenomTick: (enemy, damage) => {
          const ex = enemy.x;
          const ez = enemy.z;
          const kind = enemy.kind;
          const score = enemy.score;
          const xp = enemy.xp;
          const isRealmBoss = enemy.isRealmBoss;
          this.enemies.spawnImpactRing(ex, ez, 0x4ef57c, enemy.radius * 1.45);
          const killed = this.damageEnemyScaled(enemy, damage, 0, 0);
          if (killed) {
            this.handleEnemyKilled(ex, ez, kind, score, xp, isRealmBoss);
          }
        },
      },
    );
    this.projectiles.update(dt);
    this.projectiles.updateLavaPools(
      dt,
      this.enemies.enemies,
      (enemyId, _lx, _lz) => {
        const enemy = this.enemies.enemies.find((e) => e.id === enemyId);
        if (!enemy || enemy.hp <= 0) return;
        const ex = enemy.x;
        const ez = enemy.z;
        const kind = enemy.kind;
        const score = enemy.score;
        const xp = enemy.xp;
        const isRealmBoss = enemy.isRealmBoss;
        this.enemies.spawnImpactRing(ex, ez, 0xff6b3d, 1.2);
        const killed = this.damageEnemyScaled(enemy, 1, 0, 0);
        if (killed) {
          this.handleEnemyKilled(ex, ez, kind, score, xp, isRealmBoss);
        }
      },
    );

    // Resolve collisions
    this.resolveProjectileHits();
    this.handleEliteKills();
    this.resolveShieldHits();
    this.resolvePlayerHits();
    if (this.phase !== 'playing') {
      return;
    }

    // Update biome interactive props, healing mechanics & Relic Chests
    const interactResult = this.interactables.update(
      this.player.position.x,
      this.player.position.z,
      this.player.radius,
      dt,
    );
    this.healingZoneCharge = interactResult.healingZoneCharge;

    if (interactResult.healedEvent && interactResult.healPos) {
      this.player.heal(1);
      if (interactResult.healSpeedSurge) {
        this.player.triggerSpeedSurge();
      }
      if (interactResult.chimeEvent) {
        this.audio.playWindChime(interactResult.chimeEvent.count);
      } else {
        this.audio.playPickup(true);
      }
      this.spawnWorldPopup(
        interactResult.healPos.x,
        1.6,
        interactResult.healPos.z,
        interactResult.healLabel,
        'heal',
      );
    } else if (interactResult.chimeEvent) {
      this.audio.playWindChime(interactResult.chimeEvent.count);
      this.player.triggerPop(1.14);
      this.spawnWorldPopup(
        interactResult.chimeEvent.x,
        1.6,
        interactResult.chimeEvent.z,
        `WIND CHIME • ${interactResult.chimeEvent.count}/${interactResult.chimeEvent.total}`,
        'gold',
      );
    }
    if (interactResult.collectedRelic && interactResult.relicPos) {
      this.score += 250;
      this.spawnWorldPopup(
        interactResult.relicPos.x,
        1.8,
        interactResult.relicPos.z,
        'RELIC CHEST!',
        'gold',
      );
      this.hud.showWaveToast('RELIC CHEST — CHOOSE A RELIC!', true);
      this.openRelicModal();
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
      this.player.triggerPop(collected.hasMega ? 1.24 : 1.14);
      this.audio.playPickup(collected.hasGold || collected.hasMega);
      if (collected.hasGold && this.player.hasRelic('stormMagnet')) {
        this.player.triggerSpeedSurge(1.8);
      }
      const shrine = getShrineBonuses(this.metaProgress);
      const ascScoreMult = 1 + (this.ascensionCycle - 1) * 0.5;
      const scoreMultiplier =
        (this.playerInBeacon ? BEACON_SCORE_MULTIPLIER : 1) *
        this.getComboMultiplier() *
        ascScoreMult *
        shrine.xpAndScoreMult;
      const gainedScore = Math.round(collected.score * scoreMultiplier);
      const gainedXp = Math.max(
        1,
        Math.round(collected.xp * shrine.xpAndScoreMult),
      );
      this.score += gainedScore;
      this.xp += gainedXp;
      this.spawnWorldPopup(
        this.player.position.x,
        1.55,
        this.player.position.z,
        collected.hasMega ? `MEGA XP +${gainedXp}!` : `+${gainedXp} XP`,
        collected.hasGold || collected.hasMega ? 'gold' : 'xp',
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
    if (blast.kind === 'frost') {
      this.enemies.chillEnemiesInRadius(blast.x, blast.z, blast.radius, 3.8);
    } else if (blast.kind === 'venom') {
      this.enemies.venomEnemiesInRadius(blast.x, blast.z, blast.radius, 3.6);
    } else if (blast.kind === 'lightning') {
      const arcTargets = this.enemies.findNearbyExcluding(
        blast.x,
        blast.z,
        blast.radius * 1.35,
        new Set<number>(),
        4,
      );
      for (const arcTarget of arcTargets) {
        this.projectiles.spawnLightningArc(
          blast.x,
          blast.z,
          arcTarget.x,
          arcTarget.z,
        );
      }
    } else if (blast.kind === 'magma') {
      this.enemies.spawnImpactRing(blast.x, blast.z, 0xff6b3d, blast.radius);
      this.projectiles.spawnLavaPool(blast.x, blast.z, 3.0, 3.0);
    }
    this.spawnWorldPopup(
      blast.x,
      1.8,
      blast.z,
      chainDepth > 0 ? 'CHAIN BLAST!' : blast.label,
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

  private triggerDashLaunchEffects(startX: number, startZ: number): void {
    const apexMult = this.player.hasBiomeApex() ? 1.25 : 1;

    // Desert — Mirage Afterimage: solar shockwave at dash departure point
    if (this.player.upgrades.desertMirage > 0) {
      const lv = this.player.upgrades.desertMirage;
      const radius = 4.5 + lv * 0.7;
      const dmg = (2.2 + lv * 0.9) * apexMult;
      this.enemies.spawnImpactRing(startX, startZ, 0xf5ca73, radius);
      this.triggerRadialShockwave(startX, startZ, radius, dmg);
    }

    // Alpine — Tailwind Surge: cyclone push + erase enemy shots around launch
    if (this.player.upgrades.alpineGale > 0) {
      const lv = this.player.upgrades.alpineGale;
      const radius = 5.5 + lv * 0.8;
      const rSq = radius * radius;
      this.enemies.spawnImpactRing(startX, startZ, 0x99dcff, radius);
      for (let i = this.enemies.enemyProjectiles.length - 1; i >= 0; i--) {
        const ep = this.enemies.enemyProjectiles[i];
        const dx = ep.x - startX;
        const dz = ep.z - startZ;
        if (dx * dx + dz * dz <= rSq) {
          this.enemies.removeEnemyProjectileAt(i);
        }
      }
      for (const e of this.enemies.enemies) {
        const dx = e.x - startX;
        const dz = e.z - startZ;
        const dSq = dx * dx + dz * dz;
        if (dSq <= rSq && dSq > 0.001) {
          const d = Math.sqrt(dSq);
          const push = (10 + lv * 2) * apexMult;
          e.vx += (dx / d) * push;
          e.vz += (dz / d) * push;
        }
      }
    }

    // Volcanic — Blazing Stride: scorches ground with burning lava pools along dash path
    if (this.player.upgrades.volcanicTrail > 0) {
      const lv = this.player.upgrades.volcanicTrail;
      const dir = this.player.getDashDirection();
      const count = 2 + lv;
      for (let i = 0; i < count; i++) {
        const step = i * 1.45;
        this.projectiles.spawnLavaPool(
          startX + dir.x * step,
          startZ + dir.z * step,
          2.2 * (apexMult > 1 ? 1.15 : 1),
          3.0,
        );
      }
    }

    // Waterworld — Riptide Wake: drops a live Whirlpool Mine behind the hull
    if (this.player.upgrades.waterworldTide > 0) {
      this.player.dropBonusWhirlpoolMine();
    }
  }

  private triggerBeaconShockwave(): void {
    this.audio.playBeaconBurst();
    this.arena.addShake(0.45);
    const dmg = this.player.hasRelic('beaconHeart') ? 8 : 4;
    this.triggerRadialShockwave(this.beacon.x, this.beacon.z, 11.5, dmg);

    const healed = this.player.heal(1);
    this.score += 150;
    this.spawnWorldPopup(
      this.beacon.x,
      2.2,
      this.beacon.z,
      healed ? 'BEACON BURST! +1 HP' : 'BEACON BURST! +150',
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
        const ex = e.x;
        const ez = e.z;
        const kind = e.kind;
        const score = e.score;
        const xp = e.xp;
        const isRealmBoss = e.isRealmBoss;
        const killed = this.damageEnemyScaled(
          e,
          damage,
          (dx / dist) * 11,
          (dz / dist) * 11,
        );
        if (killed) {
          this.handleEnemyKilled(ex, ez, kind, score, xp, isRealmBoss);
        }
      }
    }

    // Chain-detonate nearby explosive props (Urns / Cryo Crystals / Spore Bulbs / Storm Totems / Magma Geysers / Powder Kegs)
    if (chainDepth < 2) {
      const chained = this.interactables.detonateUrnsInRadius(cx, cz, radius);
      for (const blast of chained) {
        this.handleUrnBlast(blast, chainDepth + 1);
      }
    }
  }

  private applyCannonSplash(
    hitX: number,
    hitZ: number,
    splashRadius: number,
    splashDamage: number,
    directHitEnemyId: number,
    ringColor = 0xffb554,
  ): void {
    this.enemies.spawnImpactRing(hitX, hitZ, ringColor, splashRadius);
    const radiusSq = splashRadius * splashRadius;

    for (let k = this.enemies.enemies.length - 1; k >= 0; k--) {
      const other = this.enemies.enemies[k];
      if (other.id === directHitEnemyId) continue;
      const dx = other.x - hitX;
      const dz = other.z - hitZ;
      const distSq = dx * dx + dz * dz;
      if (distSq <= radiusSq) {
        const dist = Math.sqrt(distSq) || 1;
        const ox = other.x;
        const oz = other.z;
        const kind = other.kind;
        const score = other.score;
        const xp = other.xp;
        const isRealmBoss = other.isRealmBoss;
        const killed = this.damageEnemyScaled(
          other,
          splashDamage,
          (dx / dist) * 7.5,
          (dz / dist) * 7.5,
        );
        if (killed) {
          this.handleEnemyKilled(ox, oz, kind, score, xp, isRealmBoss);
        }
      }
    }

    const splashedProps = this.interactables.detonateUrnsInRadius(
      hitX,
      hitZ,
      splashRadius,
    );
    for (const blast of splashedProps) {
      this.handleUrnBlast(blast, 0);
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

      // Check explosive props (Urns / Cryo Crystals / Spore Bulbs / Storm Totems / Magma Geysers / Powder Kegs) along projectile path
      const urnBlast = this.interactables.checkProjectileHit(
        p.x,
        p.z,
        p.radius,
      );
      if (urnBlast) {
        if (p.leavesLavaPool) {
          this.projectiles.spawnLavaPool(
            p.x,
            p.z,
            p.splashRadius > 0 ? p.splashRadius * 0.85 : 2.4,
            2.6,
          );
        }
        this.handleUrnBlast(urnBlast);
        if (p.pierceLeft > 0) {
          p.pierceLeft -= 1;
        } else {
          this.projectiles.removeAt(i);
          continue;
        }
      }

      for (let j = this.enemies.enemies.length - 1; j >= 0; j--) {
        if (j >= this.enemies.enemies.length) continue;
        const e = this.enemies.enemies[j];
        if (p.hitEnemyIds.has(e.id)) continue;

        const dx = e.x - p.x;
        const dz = e.z - p.z;
        const hitDist = e.radius + p.radius;
        if (dx * dx + dz * dz <= hitDist * hitDist) {
          p.hitEnemyIds.add(e.id);
          const enemyId = e.id;
          const enemyX = e.x;
          const enemyZ = e.z;
          const enemyKind = e.kind;
          const enemyScore = e.score;
          const enemyXp = e.xp;
          const isRealmBoss = e.isRealmBoss;

          const wasChilled = e.chillTimer > 0;
          const wasVenomed = e.venomTimer > 0;

          if (p.appliesChill) {
            this.enemies.applyChill(e, 2.8);
          }

          const speed = Math.hypot(p.vx, p.vz) || 1;
          const roll = this.player.rollDamage(
            p.damage,
            this.arenaEnv.damageMult,
          );
          const finalDamage = roll.damage * this.getTargetDamageBonus(e);
          const kb = (p.splashRadius > 0 ? 4.4 : 3.2) * (roll.crit ? 1.5 : 1);
          const killed = this.enemies.damageEnemy(
            e,
            finalDamage,
            (p.vx / speed) * kb,
            (p.vz / speed) * kb,
          );
          if (roll.crit) {
            this.spawnWorldPopup(enemyX, 1.6, enemyZ, 'CRIT!', 'crit');
            // Desert — Solar Flare: crits detonate a golden AoE splash
            if (this.player.upgrades.desertSunburn > 0) {
              const lv = this.player.upgrades.desertSunburn;
              const flareR = 3.4 + lv * 0.5;
              const flareDmg = Math.max(1, p.damage * (0.55 + lv * 0.15));
              this.applyCannonSplash(
                enemyX,
                enemyZ,
                flareR,
                flareDmg,
                enemyId,
                0xff9c42,
              );
            }
          }

          if (killed) {
            this.handleEnemyKilled(
              enemyX,
              enemyZ,
              enemyKind,
              enemyScore,
              enemyXp,
              isRealmBoss,
            );
            // Tundra — Glacial Shatter (from evolution OR tundraShatter card on chilled kills)
            const shatterLv = this.player.upgrades.tundraShatter;
            if (p.shatterOnKill || (wasChilled && shatterLv > 0)) {
              const splinterCount =
                (p.shatterOnKill ? 3 : 0) + (shatterLv > 0 ? 2 + shatterLv : 0);
              this.projectiles.fireFrostSplinters(
                enemyX,
                enemyZ,
                Math.min(7, Math.max(3, splinterCount)),
              );
              this.enemies.spawnImpactRing(enemyX, enemyZ, 0x7eeeff, 3.0);
            }
            // Rainforest — Spore Contagion: venomed kills burst & spread venom
            if (wasVenomed && this.player.upgrades.rainforestContagion > 0) {
              const lv = this.player.upgrades.rainforestContagion;
              const r = 4.4 + lv * 0.5;
              this.enemies.venomEnemiesInRadius(enemyX, enemyZ, r, 3.4);
              this.applyCannonSplash(
                enemyX,
                enemyZ,
                r,
                1.2 * lv,
                enemyId,
                0x52f28e,
              );
            }
            // Volcanic — Pyroclastic Core: chance for explosive magma blast on kill
            if (this.player.upgrades.volcanicEruption > 0) {
              const lv = this.player.upgrades.volcanicEruption;
              if (Math.random() < 0.3 + lv * 0.15) {
                this.applyCannonSplash(
                  enemyX,
                  enemyZ,
                  4.0,
                  2.0,
                  enemyId,
                  0xff472e,
                );
              }
            }
          } else {
            if (p.appliesVenom) {
              this.enemies.applyVenom(e, 3.2);
            }
            this.audio.playHit();
          }

          if (p.splashRadius > 0) {
            const splashDmg = Math.max(1, Math.ceil(p.damage * 0.7));
            this.applyCannonSplash(
              enemyX,
              enemyZ,
              p.splashRadius,
              splashDmg,
              enemyId,
              p.style === 'magmaSplash' ? 0xff6b3d : 0xffb554,
            );
          }

          if (p.leavesLavaPool) {
            this.projectiles.spawnLavaPool(
              p.x,
              p.z,
              p.splashRadius > 0 ? p.splashRadius * 0.85 : 2.4,
              2.6,
            );
          }

          // Alpine Valley Storm Spears: Chain Lightning arcs across nearby unhit enemies
          if (p.chainLightningCount > 0) {
            const chainTargets = this.enemies.findNearbyExcluding(
              enemyX,
              enemyZ,
              8.2,
              p.hitEnemyIds,
              p.chainLightningCount,
            );
            const arcDmg = 1 + this.player.upgrades.alpineOverload * 0.35;
            let prevX = enemyX;
            let prevZ = enemyZ;
            for (const chainTarget of chainTargets) {
              if (chainTarget.hp <= 0) continue;
              const tx = chainTarget.x;
              const tz = chainTarget.z;
              const tKind = chainTarget.kind;
              const tScore = chainTarget.score;
              const tXp = chainTarget.xp;
              const tRealmBoss = chainTarget.isRealmBoss;
              this.projectiles.spawnLightningArc(prevX, prevZ, tx, tz);
              this.enemies.spawnImpactRing(tx, tz, 0x7ae2ff, 1.35);
              p.hitEnemyIds.add(chainTarget.id);
              const cdx = tx - prevX;
              const cdz = tz - prevZ;
              const cDist = Math.hypot(cdx, cdz) || 1;
              const chainKilled = this.damageEnemyScaled(
                chainTarget,
                arcDmg,
                (cdx / cDist) * 2.4,
                (cdz / cDist) * 2.4,
              );
              if (chainKilled) {
                this.handleEnemyKilled(tx, tz, tKind, tScore, tXp, tRealmBoss);
              }
              prevX = tx;
              prevZ = tz;
            }
          }

          // Dense Rainforest Thorn Chakrams: ricochet toward nearest unhit foe
          if (p.ricochetLeft > 0) {
            const nextTarget = this.enemies.findNearestExcluding(
              enemyX,
              enemyZ,
              11.5,
              p.hitEnemyIds,
            );
            if (nextTarget) {
              p.ricochetLeft -= 1;
              this.projectiles.redirectProjectile(p, nextTarget.x, nextTarget.z);
              this.enemies.spawnImpactRing(enemyX, enemyZ, 0x52f28e, 1.5);
              break;
            }
            p.ricochetLeft = 0;
          }

          if (p.pierceLeft > 0) {
            p.pierceLeft -= 1;
            j = Math.min(j, this.enemies.enemies.length);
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
          const ex = e.x;
          const ez = e.z;
          const kind = e.kind;
          const score = e.score;
          const xp = e.xp;
          const isRealmBoss = e.isRealmBoss;
          const killed = this.damageEnemyScaled(
            e,
            orb.damage,
            (pdx / dist) * 8.5,
            (pdz / dist) * 8.5,
          );
          if (killed) {
            this.handleEnemyKilled(ex, ez, kind, score, xp, isRealmBoss);
          } else {
            if (orb.appliesVenom) {
              this.enemies.applyVenom(e, 2.8);
            }
            this.audio.playHit();
          }
        }
      }
    }
  }

  private resolvePlayerHits(): void {
    // Dash i-frames: bodies and enemy shots pass straight through
    if (this.player.isDashInvulnerable()) return;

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
    // Check Frost Aegis / Ironclad Hull Plating absorption first (preserves combo!)
    const aegis = this.player.tryAbsorbWithAegis();
    if (aegis.absorbed) {
      this.audio.playAegisBlock(aegis.kind);
      this.arena.addShake(0.3);
      const ringColor = aegis.kind === 'frost' ? 0x7eeeff : 0xf5ca73;
      this.enemies.spawnImpactRing(
        this.player.position.x,
        this.player.position.z,
        ringColor,
        aegis.radius,
      );
      if (aegis.kind === 'frost') {
        this.enemies.chillEnemiesInRadius(
          this.player.position.x,
          this.player.position.z,
          aegis.radius,
          3.6,
        );
        this.triggerRadialShockwave(
          this.player.position.x,
          this.player.position.z,
          aegis.radius,
          1,
        );
      } else {
        const rSq = aegis.radius * aegis.radius;
        for (const enemy of this.enemies.enemies) {
          const edx = enemy.x - this.player.position.x;
          const edz = enemy.z - this.player.position.z;
          const dSq = edx * edx + edz * edz;
          if (dSq <= rSq) {
            const dist = Math.sqrt(dSq) || 1;
            enemy.vx += (edx / dist) * 11;
            enemy.vz += (edz / dist) * 11;
          }
        }
      }
      this.spawnWorldPopup(
        this.player.position.x,
        1.85,
        this.player.position.z,
        aegis.kind === 'frost'
          ? 'FROST AEGIS SHATTER!'
          : 'IRONCLAD HULL BLOCKED!',
        'gold',
      );
      return false;
    }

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
    isRealmBoss = false,
  ): void {
    this.totalRunKills += 1;

    // Relic — Vampiric Scarab: restore +1 HP every 25 kills
    if (
      this.player.hasRelic('vampiricScarab') &&
      this.totalRunKills % 25 === 0
    ) {
      if (this.player.heal(1)) {
        this.spawnWorldPopup(
          this.player.position.x,
          1.8,
          this.player.position.z,
          '🪲 SCARAB +1 HP',
          'heal',
        );
      }
    }

    // Relic — Volatile Sigil: mini shockwave every 5th kill
    if (
      this.player.hasRelic('volatileSigil') &&
      this.totalRunKills % 5 === 0
    ) {
      this.enemies.spawnImpactRing(x, z, 0xfb7185, 4.5);
      this.applyCannonSplash(x, z, 4.5, 1.8, -1, 0xfb7185);
    }

    // Ramp kill-streak combo & ignite Sunstone Fever at 12+ streak
    this.comboCount += 1;
    if (this.comboCount > this.runPeakCombo) {
      this.runPeakCombo = this.comboCount;
    }
    this.comboTimer = COMBO_DECAY_SECONDS;
    if (!this.feverActive && this.comboCount >= FEVER_COMBO_THRESHOLD) {
      this.feverActive = true;
      this.audio.playBeaconBurst();
      this.arena.addShake(0.28);
      this.hud.showWaveToast('SUNSTONE FEVER! +30% FIRE RATE', true);
    }

    const shrine = getShrineBonuses(this.metaProgress);
    const ascScoreMult = 1 + (this.ascensionCycle - 1) * 0.5;
    const totalMult =
      (this.playerInBeacon ? BEACON_SCORE_MULTIPLIER : 1) *
      this.getComboMultiplier();

    const heavy =
      kind === 'juggernaut' || kind === 'scorpion' || kind === 'warlord';
    this.audio.playKill(heavy);
    if (kind === 'warlord') {
      this.runBossesSlain += 1;
      this.arena.addShake(0.55);
      this.hitstopTimer = 0.045;
    } else if (kind === 'juggernaut' || kind === 'scorpion') {
      this.arena.addShake(0.22);
    }

    const gained = Math.round(
      baseScore * totalMult * ascScoreMult * shrine.xpAndScoreMult,
    );
    this.score += gained;
    this.spawnWorldPopup(
      x,
      1.2,
      z,
      totalMult > 1 ? `+${gained} (${totalMult}×)` : `+${gained}`,
      totalMult > 1 || kind === 'warlord' ? 'gold' : 'score',
    );

    if (this.currentBiome.healingStyle === 'phoenixCinder') {
      this.volcanicKillCounter += 1;
      if (this.volcanicKillCounter % 8 === 0) {
        this.interactables.spawnPhoenixCinder(x, z);
        this.spawnWorldPopup(x, 1.75, z, 'PHOENIX CINDER!', 'gold');
      }
    }

    if (isRealmBoss && !this.wave10BossDefeated) {
      this.wave10BossDefeated = true;
      this.runRealmsCleared += 1;
      this.clearedBiomes = markBiomeCleared(this.currentBiome.id);
      const next = this.getNextRunBiome();
      const portalColor = next
        ? next.atmosphere.portalColor
        : this.currentBiome.atmosphere.portalColor;
      const portalLabel = next ? next.name : 'GRAND VICTORY';
      this.portal.open(0, 0, portalColor, portalLabel);
      this.audio.playPortalOpen();
      this.hud.showWaveToast(
        next
          ? `REALM PORTAL OPEN — ENTER TO TRAVEL TO ${next.name.toUpperCase()}`
          : 'ALL REALMS CONQUERED — ENTER VICTORY PORTAL!',
        true,
      );
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        this.pickups.spawnShard(
          x + Math.cos(a) * 1.5,
          z + Math.sin(a) * 1.5,
          Math.round(xp / 4),
          true,
        );
      }
      return;
    }

    if (kind === 'warlord') {
      // Mid-stage Biome Lord drops a Treasure Relic Chest + celebratory golden shards
      this.interactables.spawnRelicChest(x, z);
      this.hud.showWaveToast('RELIC CHEST DROPPED!', true);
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
    variant: 'score' | 'xp' | 'gold' | 'heal' | 'crit',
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
    const portalScreenPos = this.portal.active
      ? this.arena.projectToScreen(this.portal.x, 2.2, this.portal.z)
      : null;
    const gateWarningScreenPos =
      this.phase === 'playing'
        ? this.arena.getOffscreenPulsingGateScreenPos(
            this.player.position.x,
            this.player.position.z,
          )
        : null;
    const aegis = this.player.getAegisState();
    const dash = this.player.getDashState();

    this.audio.setBiomeAmbience(
      this.currentBiome.id,
      this.phase === 'playing',
    );

    const nextBiome = this.getNextRunBiome();
    const bossEntity =
      this.phase === 'playing' ? this.enemies.getActiveBoss() : null;
    const activeBoss: BossHudState | null = bossEntity
      ? {
          name: this.currentBiome.bossName,
          subtitle: bossEntity.isRealmBoss
            ? bossEntity.hp <= bossEntity.maxHp * 0.5
              ? 'REALM LORD • PHASE II ENRAGED'
              : 'WAVE 10 REALM LORD'
            : bossEntity.hp <= bossEntity.maxHp * 0.5
              ? 'MINI-BOSS • PHASE II'
              : 'WAVE 5 MINI-BOSS',
          hp: Math.max(0, Math.ceil(bossEntity.hp)),
          maxHp: Math.max(1, Math.ceil(bossEntity.maxHp)),
          phase2: bossEntity.hp <= bossEntity.maxHp * 0.5,
          isRealmBoss: bossEntity.isRealmBoss,
          signatureAttack: this.enemies.getBossSignatureAttackName(
            this.currentBiome.id,
          ),
        }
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
      elapsedSeconds:
        this.phase === 'victory' ? this.totalRunSeconds : this.elapsedSeconds,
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
      relics: this.player.getRelics(),
      biomeId: this.currentBiome.id,
      biomeName: this.currentBiome.name,
      biomeAccent: this.currentBiome.accentHex,
      biomeIndex: this.biomeStageIndex,
      totalBiomes: this.runBiomeOrder.length,
      nextBiomeId: nextBiome ? nextBiome.id : null,
      randomBiomeOrder: this.manualStartBiome === null,
      wave10BossActive:
        this.wave10BossSpawned &&
        !this.wave10BossDefeated &&
        this.enemies.hasActiveRealmBoss(),
      activeBoss,
      ascensionCycle: this.ascensionCycle,
      realmPortalOpen: this.portal.active,
      portalScreenPos,
      aegisVisible: aegis.visible,
      aegisReady: aegis.ready,
      aegisCharge: aegis.charge,
      dashReady: dash.ready,
      dashCharge: dash.charge,
      healingZoneCharge: this.healingZoneCharge,
      arenaEventBanner:
        this.phase === 'playing' ? this.arenaEnv.eventBanner : null,
      arenaEventUrgent: this.arenaEnv.eventUrgent,
      arenaZoneBadge:
        this.phase === 'playing' ? this.arenaEnv.zoneBadge : null,
      arenaZoneDanger: this.arenaEnv.zoneDanger,
      clearedBiomes: this.clearedBiomes,
      metaProgress: this.metaProgress,
      runSummary: this.getCurrentRunSummary(),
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

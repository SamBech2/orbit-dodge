import {
  ACTIVE_BIOMES,
  getBiomeConfig,
  type BiomeConfig,
} from '../game/biomes';
import { UPGRADE_CATALOG } from '../game/constants';
import {
  SHRINE_BLESSINGS,
  getNextBlessingCost,
} from '../game/meta';
import {
  BIOME_APEX_EVOLUTIONS,
  BIOME_UPGRADE_CATALOG,
  RELIC_MAP,
  computeCarriedUpgrades,
} from '../game/relics';
import type {
  BiomeId,
  HudSnapshot,
  MetaProgress,
  RelicId,
  RelicOption,
  RunSummary,
  ScreenPoint,
  ShrineBlessingId,
  UpgradeId,
  UpgradeLevels,
  UpgradeModalActions,
  UpgradeOption,
} from '../game/types';

export interface HudCallbacks {
  onStart: () => void;
  onRestart: () => void;
  onEnterEndless: () => void;
  onPurchaseBlessing: (id: ShrineBlessingId) => void;
  onPauseToggle: () => void;
  onReturnToMenu: () => void;
  onMuteToggle: () => void;
  onOpenShowcase: () => void;
  onSelectUpgrade: (id: UpgradeId) => void;
  onSelectRelic: (id: RelicId) => void;
  onRerollUpgrades: () => void;
  onBanishUpgrade: (id: UpgradeId) => void;
  onDash: () => void;
  onSelectBiome: (id: BiomeId | null) => void;
  onAdvanceBiome: () => void;
}

const MODAL_LOCK_MS = 350;

const SHORT_BIOME_TAGS: Record<BiomeId, string> = {
  desert: 'DESERT',
  tundra: 'TUNDRA',
  rainforest: 'RAINFOREST',
  alpine: 'ALPINE',
  volcanic: 'VOLCANIC',
  waterworld: 'WATERWORLD',
};

const GAMEOVER_TITLES: Record<BiomeId, string> = {
  desert: 'Fallen in the Sand',
  tundra: 'Claimed by the Frost',
  rainforest: 'Swallowed by the Canopy',
  alpine: 'Lost to the Gale',
  volcanic: 'Consumed by Ash',
  waterworld: 'Lost Beneath the Waves',
};

function formatTime(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function shortKitTerm(summaryLine: string): string {
  const dashIdx = summaryLine.indexOf('—');
  return (dashIdx >= 0 ? summaryLine.slice(0, dashIdx) : summaryLine).trim();
}

function getShortBiomeTag(biomeId: BiomeId, biomeName: string): string {
  return SHORT_BIOME_TAGS[biomeId] ?? biomeName.toUpperCase();
}

export class HudController {
  private readonly hudRoot: HTMLElement;
  private readonly hpContainer: HTMLElement;
  private readonly xpFill: HTMLElement;
  private readonly levelLabel: HTMLElement;
  private readonly aegisPill: HTMLElement;
  private readonly aegisLabel: HTMLElement;
  private readonly aegisFill: HTMLElement;
  private readonly waveLabel: HTMLElement;
  private readonly scoreLabel: HTMLElement;
  private readonly timeLabel: HTMLElement;
  private readonly comboPill: HTMLElement;
  private readonly comboLabel: HTMLElement;
  private readonly comboFill: HTMLElement;
  private readonly bossHud: HTMLElement;
  private readonly bossHudName: HTMLElement;
  private readonly bossHudSub: HTMLElement;
  private readonly bossHudFill: HTMLElement;
  private readonly bossHudSkill: HTMLElement;
  private readonly bossHudHp: HTMLElement;
  private readonly portalBanner: HTMLElement;
  private readonly portalArrow: HTMLElement;
  private readonly beaconBanner: HTMLElement;
  private readonly beaconArrow: HTMLElement;
  private readonly healZoneBanner: HTMLElement;
  private readonly healZoneLabel: HTMLElement;
  private readonly healZoneFill: HTMLElement;
  private readonly arenaEventBanner: HTMLElement;
  private readonly arenaZonePill: HTMLElement;
  private readonly gateWarningArrow: HTMLElement;
  private readonly activeUpgradesStrip: HTMLElement;
  private readonly waveToast: HTMLElement;
  private readonly popupLayer: HTMLElement;

  private readonly pauseBtn: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly pauseScreen: HTMLElement;

  private readonly startScreen: HTMLElement;
  private readonly biomeSelector: HTMLElement;
  private readonly startBestLabel: HTMLElement;
  private readonly shrineOpenBtn: HTMLButtonElement;
  private readonly shrineModal: HTMLElement;
  private readonly shrineEssenceValue: HTMLElement;
  private readonly shrineCareerStats: HTMLElement;
  private readonly shrineBlessingsGrid: HTMLElement;

  private readonly biomeClearScreen: HTMLElement;
  private readonly biomeClearNameLabel: HTMLElement;
  private readonly biomeClearScoreLabel: HTMLElement;
  private readonly biomeClearLevelLabel: HTMLElement;
  private readonly biomeClearCarryover: HTMLElement;
  private readonly nextBiomePreview: HTMLElement;
  private readonly nextBiomeNameLabel: HTMLElement;
  private readonly nextBiomeHeroLabel: HTMLElement;
  private readonly nextBiomeAttackLabel: HTMLElement;
  private readonly nextBiomeDefenseLabel: HTMLElement;
  private readonly nextBiomeHealingLabel: HTMLElement;

  private readonly victoryScreen: HTMLElement;
  private readonly victoryRealmsContainer: HTMLElement;
  private readonly victoryScoreLabel: HTMLElement;
  private readonly victoryBestLabel: HTMLElement;
  private readonly victoryTimeLabel: HTMLElement;
  private readonly victoryLevelLabel: HTMLElement;
  private readonly victoryTelemetry: HTMLElement;
  private readonly victoryEndlessBtn: HTMLButtonElement;

  private readonly gameOverScreen: HTMLElement;
  private readonly gameOverTitleLabel: HTMLElement;
  private readonly finalScoreLabel: HTMLElement;
  private readonly finalBestLabel: HTMLElement;
  private readonly finalTimeLabel: HTMLElement;
  private readonly finalWaveLabel: HTMLElement;
  private readonly gameOverTelemetry: HTMLElement;

  private readonly upgradeModal: HTMLElement;
  private readonly upgradeModalEyebrow: HTMLElement;
  private readonly upgradeModalTitle: HTMLElement;
  private readonly upgradeActionsRow: HTMLElement;
  private readonly upgradeCardsContainer: HTMLElement;
  private readonly modalBuildSummary: HTMLElement;
  private readonly rerollBtn: HTMLButtonElement;
  private readonly banishHint: HTMLElement;
  private readonly dashBtn: HTMLButtonElement;
  private readonly dashFill: HTMLElement;
  private modalActions: UpgradeModalActions = { rerollsLeft: 0, banishesLeft: 0 };

  private readonly callbacks: HudCallbacks;
  private currentOptions: UpgradeOption[] = [];
  private currentRelicOptions: RelicOption[] = [];
  private modalMode: 'upgrade' | 'relic' = 'upgrade';
  private isUpgradeModalOpen = false;
  private isShrineModalOpen = false;
  private lastMetaSig = '';
  private modalUnlockAt = 0;
  private lastPhase: HudSnapshot['phase'] | null = null;
  private activeBiomeId: BiomeId = 'desert';
  private lastHp = -1;
  private lastMaxHp = -1;
  private lastUpgradeSig = '';
  private lastBiomeSelectorSig = '';
  private toastTimeout = 0;

  constructor(callbacks: HudCallbacks) {
    this.callbacks = callbacks;

    this.hudRoot = this.requireEl('hud');
    this.hpContainer = this.requireEl('hp-pips');
    this.xpFill = this.requireEl('xp-fill');
    this.levelLabel = this.requireEl('level-label');
    this.aegisPill = this.requireEl('aegis-pill');
    this.aegisLabel = this.requireEl('aegis-label');
    this.aegisFill = this.requireEl('aegis-fill');
    this.waveLabel = this.requireEl('wave-label');
    this.scoreLabel = this.requireEl('score-label');
    this.timeLabel = this.requireEl('time-label');
    this.comboPill = this.requireEl('combo-pill');
    this.comboLabel = this.requireEl('combo-label');
    this.comboFill = this.requireEl('combo-fill');
    this.bossHud = this.requireEl('boss-hud');
    this.bossHudName = this.requireEl('boss-hud-name');
    this.bossHudSub = this.requireEl('boss-hud-sub');
    this.bossHudFill = this.requireEl('boss-hud-fill');
    this.bossHudSkill = this.requireEl('boss-hud-skill');
    this.bossHudHp = this.requireEl('boss-hud-hp');
    this.portalBanner = this.requireEl('portal-banner');
    this.portalArrow = this.requireEl('portal-arrow');
    this.beaconBanner = this.requireEl('beacon-banner');
    this.beaconArrow = this.requireEl('beacon-arrow');
    this.healZoneBanner = this.requireEl('heal-zone-banner');
    this.healZoneLabel = this.requireEl('heal-zone-label');
    this.healZoneFill = this.requireEl('heal-zone-fill');
    this.arenaEventBanner = this.requireEl('arena-event-banner');
    this.arenaZonePill = this.requireEl('arena-zone-pill');
    this.gateWarningArrow = this.requireEl('gate-warning-arrow');
    this.activeUpgradesStrip = this.requireEl('active-upgrades');
    this.waveToast = this.requireEl('wave-toast');
    this.popupLayer = this.requireEl('popup-layer');

    this.pauseBtn = this.requireEl('pause-btn') as HTMLButtonElement;
    this.muteBtn = this.requireEl('mute-btn') as HTMLButtonElement;
    this.pauseScreen = this.requireEl('pause-screen');

    this.startScreen = this.requireEl('start-screen');
    this.biomeSelector = this.requireEl('biome-selector');
    this.startBestLabel = this.requireEl('start-best-score');
    this.shrineOpenBtn = this.requireEl('shrine-open-btn') as HTMLButtonElement;
    this.shrineModal = this.requireEl('shrine-modal');
    this.shrineEssenceValue = this.requireEl('shrine-essence-value');
    this.shrineCareerStats = this.requireEl('shrine-career-stats');
    this.shrineBlessingsGrid = this.requireEl('shrine-blessings-grid');

    this.biomeClearScreen = this.requireEl('biome-clear-screen');
    this.biomeClearNameLabel = this.requireEl('biome-clear-name');
    this.biomeClearScoreLabel = this.requireEl('biome-clear-score');
    this.biomeClearLevelLabel = this.requireEl('biome-clear-level');
    this.biomeClearCarryover = this.requireEl('biome-clear-carryover');
    this.nextBiomePreview = this.requireEl('next-biome-preview');
    this.nextBiomeNameLabel = this.requireEl('next-biome-name');
    this.nextBiomeHeroLabel = this.requireEl('next-biome-hero');
    this.nextBiomeAttackLabel = this.requireEl('next-biome-attack');
    this.nextBiomeDefenseLabel = this.requireEl('next-biome-defense');
    this.nextBiomeHealingLabel = this.requireEl('next-biome-healing');

    this.victoryScreen = this.requireEl('victory-screen');
    this.victoryRealmsContainer = this.requireEl('victory-realms');
    this.victoryScoreLabel = this.requireEl('victory-score');
    this.victoryBestLabel = this.requireEl('victory-best');
    this.victoryTimeLabel = this.requireEl('victory-time');
    this.victoryLevelLabel = this.requireEl('victory-level');
    this.victoryTelemetry = this.requireEl('victory-telemetry');
    this.victoryEndlessBtn = this.requireEl(
      'victory-endless-btn',
    ) as HTMLButtonElement;

    this.gameOverScreen = this.requireEl('gameover-screen');
    this.gameOverTitleLabel = this.requireEl('gameover-title');
    this.finalScoreLabel = this.requireEl('final-score');
    this.finalBestLabel = this.requireEl('final-best');
    this.finalTimeLabel = this.requireEl('final-time');
    this.finalWaveLabel = this.requireEl('final-wave');
    this.gameOverTelemetry = this.requireEl('gameover-telemetry');

    this.upgradeModal = this.requireEl('upgrade-modal');
    this.upgradeModalEyebrow = this.requireEl('upgrade-modal-eyebrow');
    this.upgradeModalTitle = this.requireEl('upgrade-modal-title');
    this.upgradeActionsRow = this.requireEl('upgrade-actions-row');
    this.upgradeCardsContainer = this.requireEl('upgrade-cards');
    this.modalBuildSummary = this.requireEl('modal-build-summary');
    this.rerollBtn = this.requireEl('reroll-btn') as HTMLButtonElement;
    this.banishHint = this.requireEl('banish-hint');
    this.dashBtn = this.requireEl('dash-btn') as HTMLButtonElement;
    this.dashFill = this.requireEl('dash-fill');

    this.rerollBtn.addEventListener('click', () => {
      this.requestReroll();
    });
    // pointerdown (not click) so the dash fires instantly on touch screens
    this.dashBtn.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.callbacks.onDash();
    });

    this.requireEl('start-btn').addEventListener('click', () => {
      this.closeShrineModal();
      this.callbacks.onStart();
    });
    this.shrineOpenBtn.addEventListener('click', () => {
      this.isShrineModalOpen = true;
      this.shrineModal.classList.remove('hidden');
    });
    this.requireEl('shrine-close-btn').addEventListener('click', () => {
      this.closeShrineModal();
    });
    this.requireEl('showcase-open-btn').addEventListener('click', () => {
      this.closeShrineModal();
      this.callbacks.onOpenShowcase();
    });
    this.requireEl('restart-btn').addEventListener('click', () => {
      this.callbacks.onRestart();
    });
    this.requireEl('gameover-menu-btn').addEventListener('click', () => {
      this.callbacks.onReturnToMenu();
    });
    this.requireEl('resume-btn').addEventListener('click', () => {
      this.callbacks.onPauseToggle();
    });
    this.requireEl('pause-restart-btn').addEventListener('click', () => {
      this.callbacks.onRestart();
    });
    this.requireEl('pause-menu-btn').addEventListener('click', () => {
      this.callbacks.onReturnToMenu();
    });
    this.requireEl('next-biome-btn').addEventListener('click', () => {
      this.callbacks.onAdvanceBiome();
    });
    this.victoryEndlessBtn.addEventListener('click', () => {
      this.callbacks.onEnterEndless();
    });
    this.requireEl('victory-restart-btn').addEventListener('click', () => {
      this.callbacks.onRestart();
    });
    this.requireEl('victory-menu-btn').addEventListener('click', () => {
      this.callbacks.onReturnToMenu();
    });
    this.pauseBtn.addEventListener('click', () => {
      this.callbacks.onPauseToggle();
    });
    this.muteBtn.addEventListener('click', () => {
      this.callbacks.onMuteToggle();
    });

    this.renderBiomeSelector('desert', [], true);
    window.addEventListener('keydown', this.handleKeyDown);
  }

  public showWaveToast(text: string, isBoss = false): void {
    window.clearTimeout(this.toastTimeout);
    this.waveToast.textContent = text;
    this.waveToast.classList.toggle('boss', isBoss);
    this.waveToast.classList.remove('hidden');
    this.waveToast.classList.add('visible');

    this.toastTimeout = window.setTimeout(() => {
      this.waveToast.classList.remove('visible');
      this.waveToast.classList.add('hidden');
    }, isBoss ? 2600 : 1800);
  }

  public spawnPopup(
    screenX: number,
    screenY: number,
    text: string,
    variant: 'score' | 'xp' | 'gold' | 'heal' | 'crit' = 'score',
  ): void {
    const el = document.createElement('span');
    el.className = `float-popup ${variant}`;
    el.textContent = text;
    el.style.left = `${Math.round(screenX)}px`;
    el.style.top = `${Math.round(screenY)}px`;
    this.popupLayer.appendChild(el);

    window.setTimeout(() => {
      el.remove();
    }, 780);
  }

  public showUpgradeModal(
    options: UpgradeOption[],
    currentUpgrades: UpgradeLevels,
    evolutions?: HudSnapshot['evolutions'],
    actions: UpgradeModalActions = { rerollsLeft: 0, banishesLeft: 0 },
    relics: RelicId[] = [],
  ): void {
    this.modalMode = 'upgrade';
    this.currentOptions = options;
    this.currentRelicOptions = [];
    this.modalActions = actions;
    this.upgradeModalEyebrow.textContent = 'LEVEL UP';
    this.upgradeModalTitle.textContent = 'Choose an Upgrade';
    this.upgradeActionsRow.classList.remove('hidden');
    this.rerollBtn.textContent = `↻ Reroll (${actions.rerollsLeft})  •  R`;
    this.rerollBtn.disabled = actions.rerollsLeft <= 0;
    this.banishHint.textContent =
      actions.banishesLeft > 0
        ? `✕ Banish removes a card for this realm (${actions.banishesLeft} left)`
        : 'No banishes left this realm';
    this.isUpgradeModalOpen = true;
    this.modalUnlockAt = performance.now() + MODAL_LOCK_MS;
    this.upgradeCardsContainer.innerHTML = '';

    this.renderBuildSummary(
      this.modalBuildSummary,
      currentUpgrades,
      evolutions,
      relics,
    );

    options.forEach((opt, index) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `upgrade-card rarity-${opt.rarity}${opt.biomeTag ? ' biome-signature' : ''}`;
      card.style.setProperty('--accent', opt.accent);

      const header = document.createElement('div');
      header.className = 'upgrade-card-header';

      const badge = document.createElement('span');
      badge.className = 'upgrade-badge';
      badge.textContent = `${opt.icon} LV ${opt.level + 1}/${opt.maxLevel}`;

      const rarity = document.createElement('span');
      rarity.className = opt.biomeTag
        ? 'rarity-tag biome-tag'
        : `rarity-tag ${opt.rarity}`;
      rarity.textContent = opt.biomeTag
        ? `★ ${opt.biomeTag}`
        : opt.rarity.toUpperCase();

      header.append(badge, rarity);

      const title = document.createElement('h3');
      title.className = 'upgrade-title';
      title.textContent = opt.title;

      const desc = document.createElement('p');
      desc.className = 'upgrade-desc';
      desc.textContent = opt.description;

      const keyHint = document.createElement('span');
      keyHint.className = 'upgrade-key';
      keyHint.textContent = `Tap or press ${index + 1}`;

      card.append(header, title, desc, keyHint);

      if (actions.banishesLeft > 0) {
        const banish = document.createElement('span');
        banish.className = 'upgrade-banish';
        banish.setAttribute('role', 'button');
        banish.setAttribute('aria-label', `Banish ${opt.title}`);
        banish.title = 'Banish this upgrade for the rest of the realm';
        banish.textContent = '✕';
        banish.addEventListener('click', (event) => {
          event.stopPropagation();
          this.requestBanish(opt.id);
        });
        card.appendChild(banish);
      }

      card.addEventListener('click', () => {
        this.selectUpgrade(opt.id);
      });
      this.upgradeCardsContainer.appendChild(card);
    });

    this.upgradeModal.classList.remove('hidden');
  }

  public showRelicModal(
    options: RelicOption[],
    currentUpgrades: UpgradeLevels,
    evolutions?: HudSnapshot['evolutions'],
    relics: RelicId[] = [],
  ): void {
    this.modalMode = 'relic';
    this.currentOptions = [];
    this.currentRelicOptions = options;
    this.upgradeModalEyebrow.textContent = 'RELIC CHEST • KEPT ACROSS ALL REALMS';
    this.upgradeModalTitle.textContent = 'Choose a Passive Relic';
    this.upgradeActionsRow.classList.add('hidden');
    this.isUpgradeModalOpen = true;
    this.modalUnlockAt = performance.now() + MODAL_LOCK_MS;
    this.upgradeCardsContainer.innerHTML = '';

    this.renderBuildSummary(
      this.modalBuildSummary,
      currentUpgrades,
      evolutions,
      relics,
    );

    options.forEach((relic, index) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'upgrade-card relic-card';
      card.style.setProperty('--accent', relic.accent);

      const header = document.createElement('div');
      header.className = 'upgrade-card-header';

      const badge = document.createElement('span');
      badge.className = 'upgrade-badge';
      badge.textContent = `${relic.icon} RELIC`;

      const tags = document.createElement('span');
      tags.className = 'rarity-tag relic-tag';
      tags.textContent = relic.tags.join(' • ');

      header.append(badge, tags);

      const title = document.createElement('h3');
      title.className = 'upgrade-title';
      title.textContent = relic.name;

      const desc = document.createElement('p');
      desc.className = 'upgrade-desc';
      desc.textContent = relic.description;

      const keyHint = document.createElement('span');
      keyHint.className = 'upgrade-key';
      keyHint.textContent = `Tap or press ${index + 1}`;

      card.append(header, title, desc, keyHint);
      card.addEventListener('click', () => {
        this.selectRelic(relic.id);
      });
      this.upgradeCardsContainer.appendChild(card);
    });

    this.upgradeModal.classList.remove('hidden');
  }

  public hideUpgradeModal(): void {
    this.isUpgradeModalOpen = false;
    this.currentOptions = [];
    this.currentRelicOptions = [];
    this.upgradeModal.classList.add('hidden');
  }

  public render(snapshot: HudSnapshot): void {
    this.activeBiomeId = snapshot.biomeId;
    this.hudRoot.style.setProperty('--biome-accent', snapshot.biomeAccent);

    this.muteBtn.textContent = snapshot.muted ? '🔇' : '🔊';
    this.muteBtn.setAttribute(
      'aria-label',
      snapshot.muted ? 'Unmute audio' : 'Mute audio',
    );

    const biomeSig = `${snapshot.biomeId}|${snapshot.randomBiomeOrder ? 1 : 0}|${snapshot.clearedBiomes.join(',')}`;
    if (biomeSig !== this.lastBiomeSelectorSig) {
      this.lastBiomeSelectorSig = biomeSig;
      this.renderBiomeSelector(
        snapshot.biomeId,
        snapshot.clearedBiomes,
        snapshot.randomBiomeOrder,
      );
    }

    if (snapshot.phase !== this.lastPhase) {
      this.lastPhase = snapshot.phase;
      this.startScreen.classList.toggle('hidden', snapshot.phase !== 'start');
      this.pauseScreen.classList.toggle('hidden', snapshot.phase !== 'paused');
      this.biomeClearScreen.classList.toggle(
        'hidden',
        snapshot.phase !== 'biomeClear',
      );
      this.victoryScreen.classList.toggle(
        'hidden',
        snapshot.phase !== 'victory',
      );
      this.gameOverScreen.classList.toggle(
        'hidden',
        snapshot.phase !== 'gameover',
      );
      const hideInGameHud =
        snapshot.phase === 'start' ||
        snapshot.phase === 'gameover' ||
        snapshot.phase === 'biomeClear' ||
        snapshot.phase === 'victory';
      this.hudRoot.classList.toggle('hidden', hideInGameHud);

      if (snapshot.phase !== 'levelup') {
        this.hideUpgradeModal();
      }
      if (snapshot.phase !== 'start') {
        this.closeShrineModal();
      }
      if (snapshot.phase === 'start') {
        this.startBestLabel.textContent =
          snapshot.bestScore > 0
            ? `Best Score: ${snapshot.bestScore.toLocaleString()} • ✦ ${snapshot.metaProgress.essence.toLocaleString()} Essence`
            : 'No runs yet — pick a realm and enter the arena';
      }
      if (snapshot.phase === 'biomeClear') {
        this.modalUnlockAt = performance.now() + MODAL_LOCK_MS;
        this.populateBiomeClearModal(snapshot);
      }
      if (snapshot.phase === 'victory') {
        this.modalUnlockAt = performance.now() + MODAL_LOCK_MS;
        this.populateVictoryModal(snapshot);
      }
      if (snapshot.phase === 'gameover') {
        this.gameOverTitleLabel.textContent =
          GAMEOVER_TITLES[snapshot.biomeId] ?? 'Fallen in the Arena';
        this.finalScoreLabel.textContent = snapshot.score.toLocaleString();
        this.finalBestLabel.textContent = snapshot.bestScore.toLocaleString();
        this.finalTimeLabel.textContent = formatTime(snapshot.elapsedSeconds);
        const tag = getShortBiomeTag(snapshot.biomeId, snapshot.biomeName);
        const ascPrefix =
          snapshot.ascensionCycle > 1 ? `ASC ${snapshot.ascensionCycle} • ` : '';
        this.finalWaveLabel.textContent = `${ascPrefix}${tag} • Wave ${snapshot.wave}`;
        this.renderRunTelemetry(
          this.gameOverTelemetry,
          snapshot.runSummary,
          snapshot.relics,
        );
      }
    }

    // Keep Sunstone Shrine button & modal synced with persistent Essence / Blessings
    const meta = snapshot.metaProgress;
    const metaSig = `${meta.essence}|${meta.totalRuns}|${meta.totalKills}|${meta.totalBossesSlain}|${meta.realmsClearedTotal}|${meta.highestAscension}|${meta.bestCombo}|${Object.values(meta.blessings).join(',')}`;
    if (metaSig !== this.lastMetaSig) {
      this.lastMetaSig = metaSig;
      this.shrineOpenBtn.textContent = `✦ Sunstone Shrine (${meta.essence.toLocaleString()})`;
      this.renderShrineModal(meta);
      if (snapshot.phase === 'start' && snapshot.bestScore > 0) {
        this.startBestLabel.textContent = `Best Score: ${snapshot.bestScore.toLocaleString()} • ✦ ${meta.essence.toLocaleString()} Essence`;
      }
    }

    if (snapshot.hp !== this.lastHp || snapshot.maxHp !== this.lastMaxHp) {
      this.lastHp = snapshot.hp;
      this.lastMaxHp = snapshot.maxHp;
      this.renderHpPips(snapshot.hp, snapshot.maxHp);
    }

    const upgradeSig = `${snapshot.biomeId}|${Object.values(snapshot.upgrades).join(',')}|${snapshot.relics.join(',')}|${snapshot.evolutions.solarRain ? 1 : 0}${snapshot.evolutions.blazingChakrams ? 1 : 0}${snapshot.evolutions.biomeApex ? 1 : 0}`;
    if (upgradeSig !== this.lastUpgradeSig) {
      this.lastUpgradeSig = upgradeSig;
      this.renderBuildSummary(
        this.activeUpgradesStrip,
        snapshot.upgrades,
        snapshot.evolutions,
        snapshot.relics,
      );
    }

    const xpRatio = Math.min(1, Math.max(0, snapshot.xp / snapshot.xpToNext));
    this.xpFill.style.width = `${(xpRatio * 100).toFixed(1)}%`;
    this.levelLabel.textContent = `LV ${snapshot.level}`;

    // Compact Aegis / Hull Shield indicator inside .hud-left
    const biomeCfg = getBiomeConfig(snapshot.biomeId);
    if (snapshot.aegisVisible) {
      const aegisRatio = Math.min(1, Math.max(0, snapshot.aegisCharge));
      const pct = Math.round(aegisRatio * 100);
      this.aegisPill.classList.remove('hidden');
      this.aegisPill.classList.toggle('ready', snapshot.aegisReady);
      this.aegisFill.style.width = `${(aegisRatio * 100).toFixed(1)}%`;
      this.aegisLabel.textContent = this.formatAegisLabel(
        biomeCfg,
        snapshot.aegisReady,
        pct,
      );
    } else {
      this.aegisPill.classList.add('hidden');
      this.aegisPill.classList.remove('ready');
    }

    // Dash cooldown ring (bottom-right)
    const dashRatio = Math.min(1, Math.max(0, snapshot.dashCharge));
    this.dashBtn.classList.toggle('ready', snapshot.dashReady);
    this.dashFill.style.transform = `scaleY(${dashRatio.toFixed(3)})`;

    const biomeTag = getShortBiomeTag(snapshot.biomeId, snapshot.biomeName);
    const ascTag =
      snapshot.ascensionCycle > 1 ? `ASC ${snapshot.ascensionCycle} • ` : '';
    this.waveLabel.textContent = snapshot.wave10BossActive
      ? `${ascTag}${biomeTag} • WAVE 10 BOSS`
      : snapshot.wave <= 10
        ? `${ascTag}${biomeTag} • WAVE ${snapshot.wave}/10`
        : `${ascTag}${biomeTag} • WAVE ${snapshot.wave}`;
    this.waveLabel.classList.toggle('boss', snapshot.wave10BossActive);

    this.scoreLabel.textContent = snapshot.score.toLocaleString();
    this.timeLabel.textContent = formatTime(snapshot.elapsedSeconds);

    // Compact Combo / Sunstone Fever pill (hidden below 2 streak)
    if (snapshot.comboCount >= 2 && snapshot.comboTimer > 0) {
      this.comboPill.classList.remove('hidden');
      this.comboPill.classList.toggle('fever', snapshot.feverActive);
      const mult = 1 + Math.min(4, Math.floor(snapshot.comboCount / 4));
      this.comboLabel.textContent = snapshot.feverActive
        ? `☀ FEVER ${snapshot.comboCount} • ${mult}×`
        : `${snapshot.comboCount} STREAK • ${mult}×`;
      const ratio = Math.min(
        1,
        Math.max(0, snapshot.comboTimer / Math.max(0.1, snapshot.comboMaxTimer)),
      );
      this.comboFill.style.width = `${(ratio * 100).toFixed(1)}%`;
    } else {
      this.comboPill.classList.add('hidden');
      this.comboPill.classList.remove('fever');
    }

    const isPlaying = snapshot.phase === 'playing';

    // Sprint 4: Dedicated Top-Center Biome Lord Health Bar
    if (isPlaying && snapshot.activeBoss) {
      const boss = snapshot.activeBoss;
      const pct = Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100));
      this.bossHud.classList.remove('hidden');
      this.bossHud.classList.toggle('phase2', boss.phase2);
      this.bossHud.classList.toggle('realm-boss', boss.isRealmBoss);
      this.bossHudName.textContent = boss.name.toUpperCase();
      this.bossHudSub.textContent = boss.subtitle;
      this.bossHudSkill.textContent = `✦ ${boss.signatureAttack}`;
      this.bossHudHp.textContent = `${boss.hp} / ${boss.maxHp}`;
      this.bossHudFill.style.width = `${pct.toFixed(1)}%`;
    } else {
      this.bossHud.classList.add('hidden');
      this.bossHud.classList.remove('phase2', 'realm-boss');
    }

    // Wave 10 Realm Portal banner + directional edge arrow
    if (isPlaying && snapshot.realmPortalOpen) {
      this.portalBanner.classList.remove('hidden');
      this.updateEdgeArrow(this.portalArrow, snapshot.portalScreenPos);
    } else {
      this.portalBanner.classList.add('hidden');
      this.portalArrow.classList.add('hidden');
    }

    // Sunstone / Biome Beacon banner + edge arrow
    if (isPlaying && snapshot.beaconActive) {
      this.beaconBanner.classList.remove('hidden');
      this.beaconBanner.classList.toggle('boosted', snapshot.playerInBeacon);
      const secs = Math.ceil(snapshot.beaconRemaining);
      const pct = Math.round(snapshot.beaconCharge * 100);
      if (snapshot.beaconTriggered) {
        this.beaconBanner.textContent = `BEACON 2× OVERDRIVE • ${secs}s`;
      } else if (snapshot.playerInBeacon) {
        this.beaconBanner.textContent = `BEACON 2× • CHARGING ${pct}% • ${secs}s`;
      } else {
        this.beaconBanner.textContent = `REALM BEACON • ${secs}s`;
      }
      this.updateEdgeArrow(this.beaconArrow, snapshot.beaconScreenPos);
    } else {
      this.beaconBanner.classList.add('hidden');
      this.beaconBanner.classList.remove('boosted');
      this.beaconArrow.classList.add('hidden');
    }

    // Healing Zone Charge indicator (Thermal Hot-Spring in Tundra / Wind Chimes in Alpine)
    if (isPlaying && snapshot.healingZoneCharge > 0.02) {
      const healRatio = Math.min(1, Math.max(0, snapshot.healingZoneCharge));
      this.healZoneBanner.classList.remove('hidden');
      this.healZoneLabel.textContent = this.formatHealZoneLabel(
        snapshot.biomeId,
        healRatio,
      );
      this.healZoneFill.style.width = `${(healRatio * 100).toFixed(1)}%`;
    } else {
      this.healZoneBanner.classList.add('hidden');
    }

    // Sprint 2: Active biome wave event banner
    if (isPlaying && snapshot.arenaEventBanner) {
      this.arenaEventBanner.classList.remove('hidden');
      this.arenaEventBanner.classList.toggle('urgent', snapshot.arenaEventUrgent);
      this.arenaEventBanner.textContent = snapshot.arenaEventBanner;
    } else {
      this.arenaEventBanner.classList.add('hidden');
      this.arenaEventBanner.classList.remove('urgent');
    }

    // Sprint 2: Tactical hazard zone buff / danger warning pill
    if (isPlaying && snapshot.arenaZoneBadge) {
      this.arenaZonePill.classList.remove('hidden');
      this.arenaZonePill.classList.toggle('danger', snapshot.arenaZoneDanger);
      this.arenaZonePill.textContent = snapshot.arenaZoneBadge;
    } else {
      this.arenaZonePill.classList.add('hidden');
      this.arenaZonePill.classList.remove('danger');
    }

    this.updateEdgeArrow(
      this.gateWarningArrow,
      isPlaying ? snapshot.gateWarningScreenPos : null,
    );
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.clearTimeout(this.toastTimeout);
  }

  private renderBiomeSelector(
    selectedBiomeId: BiomeId,
    clearedBiomes: BiomeId[],
    randomBiomeOrder: boolean,
  ): void {
    this.biomeSelector.innerHTML = '';

    // Default full-width Random Realm Rotation card
    const previewBiome = getBiomeConfig(selectedBiomeId);
    const randomCard = document.createElement('button');
    randomCard.type = 'button';
    randomCard.className = randomBiomeOrder
      ? 'biome-card random-biome-card selected'
      : 'biome-card random-biome-card';
    randomCard.setAttribute('role', 'radio');
    randomCard.setAttribute('aria-checked', String(randomBiomeOrder));
    randomCard.style.setProperty('--biome-accent', previewBiome.accentHex);

    const randTop = document.createElement('div');
    randTop.className = 'biome-card-top';
    const randTitle = document.createElement('span');
    randTitle.className = 'biome-name';
    randTitle.textContent = '🎲 Random Realm Rotation';
    const randTag = document.createElement('span');
    randTag.className = 'biome-cleared-badge';
    randTag.textContent = randomBiomeOrder ? 'ACTIVE' : 'SHUFFLE ALL 6';
    randTop.append(randTitle, randTag);

    const randSub = document.createElement('span');
    randSub.className = 'biome-kit';
    randSub.textContent = randomBiomeOrder
      ? `Starting in ${previewBiome.name} — tap to re-roll, or pick any realm below (remaining 5 stay shuffled)`
      : 'Tap to rotate to a random starting realm and shuffle all 6 realms every run';

    randomCard.append(randTop, randSub);
    randomCard.addEventListener('click', () => {
      this.callbacks.onSelectBiome(null);
    });
    this.biomeSelector.appendChild(randomCard);

    for (const biome of ACTIVE_BIOMES) {
      const isSelected = !randomBiomeOrder && biome.id === selectedBiomeId;
      const isCleared = clearedBiomes.includes(biome.id);

      const card = document.createElement('button');
      card.type = 'button';
      card.className = isSelected ? 'biome-card selected' : 'biome-card';
      card.dataset.biomeId = biome.id;
      card.setAttribute('role', 'radio');
      card.setAttribute('aria-checked', String(isSelected));
      card.style.setProperty('--biome-accent', biome.accentHex);

      const summary = `${shortKitTerm(biome.kitSummary.attack)} • ${shortKitTerm(biome.kitSummary.defense)} • ${shortKitTerm(biome.kitSummary.healing)}`;
      card.title = `${biome.name} (${biome.heroName}) — ${summary}`;

      const top = document.createElement('div');
      top.className = 'biome-card-top';

      const nameEl = document.createElement('span');
      nameEl.className = 'biome-name';
      nameEl.textContent = biome.name;
      top.appendChild(nameEl);

      if (isCleared) {
        const badge = document.createElement('span');
        badge.className = 'biome-cleared-badge';
        badge.textContent = '★ CLEARED';
        top.appendChild(badge);
      }

      const heroEl = document.createElement('span');
      heroEl.className = 'biome-hero';
      heroEl.textContent = biome.heroName;

      const kitEl = document.createElement('span');
      kitEl.className = 'biome-kit';
      kitEl.textContent = summary;

      card.append(top, heroEl, kitEl);
      card.addEventListener('click', () => {
        this.callbacks.onSelectBiome(biome.id);
      });
      this.biomeSelector.appendChild(card);
    }
  }

  private populateBiomeClearModal(snapshot: HudSnapshot): void {
    this.biomeClearNameLabel.textContent = snapshot.biomeName;
    this.biomeClearScoreLabel.textContent = snapshot.score.toLocaleString();
    this.biomeClearLevelLabel.textContent =
      'Top 3 Upgrades • All Relics • +1 HP • +15% DMG';

    // Show exact top-3 upgrades + relics carrying over across the Realm Portal
    this.biomeClearCarryover.innerHTML = '';
    const carried = computeCarriedUpgrades(snapshot.upgrades);
    const biome = getBiomeConfig(snapshot.biomeId);
    for (const item of carried) {
      const meta = UPGRADE_CATALOG.find((u) => u.id === item.id);
      if (!meta) continue;
      const override = biome.upgradeOverrides[item.id];
      const chip = document.createElement('span');
      chip.className = 'upgrade-chip';
      chip.style.setProperty('--accent', meta.accent);
      chip.textContent = `${override?.icon ?? meta.icon} ${override?.title ?? meta.title} Lv.${item.level}`;
      this.biomeClearCarryover.appendChild(chip);
    }
    for (const relicId of snapshot.relics) {
      const relic = RELIC_MAP[relicId];
      const chip = document.createElement('span');
      chip.className = 'upgrade-chip relic-chip';
      chip.style.setProperty('--accent', relic.accent);
      chip.textContent = `${relic.icon} ${relic.name}`;
      chip.title = relic.description;
      this.biomeClearCarryover.appendChild(chip);
    }

    const nextBiome = snapshot.nextBiomeId
      ? getBiomeConfig(snapshot.nextBiomeId)
      : null;
    if (nextBiome) {
      this.nextBiomePreview.classList.remove('hidden');
      this.nextBiomePreview.style.setProperty(
        '--next-accent',
        nextBiome.accentHex,
      );
      this.nextBiomeNameLabel.textContent = nextBiome.name;
      this.nextBiomeHeroLabel.textContent = nextBiome.heroName;
      this.nextBiomeAttackLabel.textContent = nextBiome.kitSummary.attack;
      this.nextBiomeDefenseLabel.textContent = nextBiome.kitSummary.defense;
      this.nextBiomeHealingLabel.textContent = nextBiome.kitSummary.healing;
    } else {
      this.nextBiomePreview.classList.add('hidden');
    }
  }

  private populateVictoryModal(snapshot: HudSnapshot): void {
    this.victoryScoreLabel.textContent = snapshot.score.toLocaleString();
    this.victoryBestLabel.textContent = snapshot.bestScore.toLocaleString();
    this.victoryTimeLabel.textContent = formatTime(snapshot.elapsedSeconds);
    this.victoryLevelLabel.textContent =
      snapshot.ascensionCycle > 1
        ? `ASC ${snapshot.ascensionCycle} • LV ${snapshot.level}`
        : `LV ${snapshot.level}`;
    this.victoryEndlessBtn.textContent = `Enter Endless Ascension ${snapshot.ascensionCycle + 1}`;

    this.victoryRealmsContainer.innerHTML = '';
    for (const biome of ACTIVE_BIOMES) {
      const badge = document.createElement('span');
      badge.className = 'victory-realm-badge';
      badge.style.setProperty('--biome-accent', biome.accentHex);
      badge.textContent = `★ ${biome.name}`;
      this.victoryRealmsContainer.appendChild(badge);
    }

    this.renderRunTelemetry(
      this.victoryTelemetry,
      snapshot.runSummary,
      snapshot.relics,
    );
  }

  private closeShrineModal(): void {
    if (!this.isShrineModalOpen) return;
    this.isShrineModalOpen = false;
    this.shrineModal.classList.add('hidden');
  }

  private renderRunTelemetry(
    container: HTMLElement,
    summary: RunSummary,
    relics: RelicId[],
  ): void {
    container.innerHTML = '';
    const stats: Array<{ label: string; value: string; highlight?: boolean }> = [
      { label: 'Foes Slain', value: summary.kills.toLocaleString() },
      { label: 'Bosses Felled', value: String(summary.bossesSlain) },
      { label: 'Peak Combo', value: `${summary.peakCombo}×` },
      {
        label: 'Sunstone Essence',
        value: `+${summary.essenceEarned} ✦`,
        highlight: true,
      },
    ];

    const row = document.createElement('div');
    row.className = 'telemetry-row';
    for (const item of stats) {
      const chip = document.createElement('div');
      chip.className = `telemetry-chip${item.highlight ? ' essence' : ''}`;
      const lbl = document.createElement('span');
      lbl.className = 'telemetry-label';
      lbl.textContent = item.label;
      const val = document.createElement('strong');
      val.className = 'telemetry-value';
      val.textContent = item.value;
      chip.append(lbl, val);
      row.appendChild(chip);
    }
    container.appendChild(row);

    if (relics.length > 0) {
      const relicRow = document.createElement('div');
      relicRow.className = 'telemetry-relics';
      for (const relicId of relics) {
        const meta = RELIC_MAP[relicId];
        if (!meta) continue;
        const chip = document.createElement('span');
        chip.className = 'upgrade-chip relic';
        chip.textContent = `${meta.icon} ${meta.name}`;
        relicRow.appendChild(chip);
      }
      container.appendChild(relicRow);
    }
  }

  private renderShrineModal(meta: MetaProgress): void {
    this.shrineEssenceValue.textContent = `✦ ${meta.essence.toLocaleString()}`;

    this.shrineCareerStats.innerHTML = '';
    const careerItems: Array<[string, string]> = [
      ['Total Runs', meta.totalRuns.toLocaleString()],
      ['Foes Slain', meta.totalKills.toLocaleString()],
      ['Bosses Felled', meta.totalBossesSlain.toLocaleString()],
      ['Realms Cleared', meta.realmsClearedTotal.toLocaleString()],
      ['Max Ascension', `ASC ${meta.highestAscension}`],
      ['Best Streak', `${meta.bestCombo}×`],
    ];
    for (const [label, value] of careerItems) {
      const box = document.createElement('div');
      box.className = 'shrine-stat';
      const lbl = document.createElement('span');
      lbl.className = 'shrine-stat-label';
      lbl.textContent = label;
      const val = document.createElement('strong');
      val.className = 'shrine-stat-value';
      val.textContent = value;
      box.append(lbl, val);
      this.shrineCareerStats.appendChild(box);
    }

    this.shrineBlessingsGrid.innerHTML = '';
    for (const spec of SHRINE_BLESSINGS) {
      const rank = meta.blessings[spec.id];
      const nextCost = getNextBlessingCost(meta, spec.id);
      const canAfford = nextCost !== null && meta.essence >= nextCost;

      const card = document.createElement('div');
      card.className = `shrine-card${rank >= spec.maxRank ? ' maxed' : ''}`;
      card.style.setProperty('--accent', spec.accent);

      const head = document.createElement('div');
      head.className = 'shrine-card-head';
      const titleWrap = document.createElement('div');
      titleWrap.className = 'shrine-card-title-wrap';
      const icon = document.createElement('span');
      icon.className = 'shrine-card-icon';
      icon.textContent = spec.icon;
      const title = document.createElement('strong');
      title.className = 'shrine-card-title';
      title.textContent = spec.name;
      titleWrap.append(icon, title);

      const rankPill = document.createElement('span');
      rankPill.className = 'shrine-rank-pill';
      rankPill.textContent = `LV ${rank}/${spec.maxRank}`;
      head.append(titleWrap, rankPill);

      const desc = document.createElement('p');
      desc.className = 'shrine-card-desc';
      desc.textContent =
        rank > 0
          ? `${spec.effectSummary(rank)} — ${spec.description}`
          : spec.description;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `shrine-buy-btn${canAfford ? ' affordable' : ''}`;
      if (nextCost === null) {
        btn.textContent = '★ MAXED';
        btn.disabled = true;
      } else {
        btn.textContent = `Bless • ✦ ${nextCost}`;
        btn.disabled = !canAfford;
        btn.addEventListener('click', () => {
          this.callbacks.onPurchaseBlessing(spec.id);
        });
      }

      card.append(head, desc, btn);
      this.shrineBlessingsGrid.appendChild(card);
    }
  }

  private formatAegisLabel(
    biome: BiomeConfig,
    ready: boolean,
    pct: number,
  ): string {
    if (biome.defenseStyle === 'frostAegis') {
      return ready ? '❄ AEGIS READY' : `❄ AEGIS ${pct}%`;
    }
    if (biome.defenseStyle === 'whirlpoolMines') {
      return ready ? '◈ HULL WARD READY' : `◈ HULL WARD ${pct}%`;
    }
    return ready ? '◈ SHIELD READY' : `◈ SHIELD ${pct}%`;
  }

  private formatHealZoneLabel(biomeId: BiomeId, healRatio: number): string {
    if (biomeId === 'alpine') {
      return `WIND CHIMES • ${Math.round(healRatio * 3)}/3`;
    }
    const pct = Math.round(healRatio * 100);
    return `THAWING SPRING • ${pct}%`;
  }

  private updateEdgeArrow(
    arrowEl: HTMLElement,
    screenPos: ScreenPoint | null,
  ): void {
    if (!screenPos || screenPos.onScreen) {
      arrowEl.classList.add('hidden');
      return;
    }

    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;
    let dx = screenPos.x - cx;
    let dy = screenPos.y - cy;
    if (!screenPos.inFront) {
      dx = -dx;
      dy = -dy;
    }

    const angle = Math.atan2(dy, dx);
    const padX = Math.max(36, cx - 34);
    const padY = Math.max(54, cy - 64);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const scale = Math.min(
      Math.abs(cos) > 0.001 ? padX / Math.abs(cos) : 9999,
      Math.abs(sin) > 0.001 ? padY / Math.abs(sin) : 9999,
    );

    const arrowX = cx + cos * scale;
    const arrowY = cy + sin * scale;

    arrowEl.style.left = `${Math.round(arrowX)}px`;
    arrowEl.style.top = `${Math.round(arrowY)}px`;
    arrowEl.style.transform = `translate(-50%, -50%) rotate(${angle + Math.PI / 2}rad)`;
    arrowEl.classList.remove('hidden');
  }

  private renderBuildSummary(
    container: HTMLElement,
    upgrades: UpgradeLevels,
    evolutions?: HudSnapshot['evolutions'],
    relics: RelicId[] = [],
  ): void {
    const biome = getBiomeConfig(this.activeBiomeId);
    container.innerHTML = '';

    if (evolutions?.solarRain) {
      const evo = document.createElement('span');
      evo.className = 'upgrade-chip evolved';
      evo.textContent = `✦ ${biome.kitSummary.evolutionA.name.toUpperCase()}`;
      evo.title = biome.kitSummary.evolutionA.desc;
      container.appendChild(evo);
    }
    if (evolutions?.blazingChakrams) {
      const evo = document.createElement('span');
      evo.className = 'upgrade-chip evolved';
      evo.textContent = `◈ ${biome.kitSummary.evolutionB.name.toUpperCase()}`;
      evo.title = biome.kitSummary.evolutionB.desc;
      container.appendChild(evo);
    }
    if (evolutions?.biomeApex) {
      const apex = BIOME_APEX_EVOLUTIONS[this.activeBiomeId];
      const evo = document.createElement('span');
      evo.className = 'upgrade-chip evolved apex';
      evo.textContent = `★ ${apex.name.toUpperCase()}`;
      evo.title = apex.desc;
      container.appendChild(evo);
    }

    for (const relicId of relics) {
      const relic = RELIC_MAP[relicId];
      const chip = document.createElement('span');
      chip.className = 'upgrade-chip relic-chip';
      chip.style.setProperty('--accent', relic.accent);
      chip.textContent = `${relic.icon}`;
      chip.title = `${relic.name}: ${relic.description}`;
      container.appendChild(chip);
    }

    for (const meta of BIOME_UPGRADE_CATALOG) {
      if (meta.biomeId !== this.activeBiomeId) continue;
      const lvl = upgrades[meta.id];
      if (lvl <= 0) continue;
      const chip = document.createElement('span');
      chip.className = 'upgrade-chip biome-chip';
      chip.style.setProperty('--accent', meta.accent);
      chip.textContent = `${meta.icon} ${lvl}`;
      chip.title = `${meta.title} Lv.${lvl} (${meta.biomeTag})`;
      container.appendChild(chip);
    }

    for (const meta of UPGRADE_CATALOG) {
      const lvl = upgrades[meta.id];
      if (lvl <= 0) continue;
      const override = biome.upgradeOverrides[meta.id];
      const icon = override?.icon ?? meta.icon;
      const title = override?.title ?? meta.title;
      const chip = document.createElement('span');
      chip.className = 'upgrade-chip';
      chip.style.setProperty('--accent', meta.accent);
      chip.textContent = `${icon} ${lvl}`;
      chip.title = `${title} Lv.${lvl}`;
      container.appendChild(chip);
    }
  }

  private renderHpPips(hp: number, maxHp: number): void {
    this.hpContainer.innerHTML = '';
    for (let i = 0; i < maxHp; i++) {
      const pip = document.createElement('span');
      pip.className = i < hp ? 'hp-pip filled' : 'hp-pip';
      this.hpContainer.appendChild(pip);
    }
  }

  private requestReroll(): void {
    if (!this.isUpgradeModalOpen || this.modalMode !== 'upgrade') return;
    if (performance.now() < this.modalUnlockAt) return;
    if (this.modalActions.rerollsLeft <= 0) return;
    this.callbacks.onRerollUpgrades();
  }

  private requestBanish(id: UpgradeId): void {
    if (!this.isUpgradeModalOpen || this.modalMode !== 'upgrade') return;
    if (performance.now() < this.modalUnlockAt) return;
    if (this.modalActions.banishesLeft <= 0) return;
    this.callbacks.onBanishUpgrade(id);
  }

  private selectUpgrade(id: UpgradeId): void {
    if (!this.isUpgradeModalOpen || this.modalMode !== 'upgrade') return;
    if (performance.now() < this.modalUnlockAt) return;
    this.hideUpgradeModal();
    this.callbacks.onSelectUpgrade(id);
  }

  private selectRelic(id: RelicId): void {
    if (!this.isUpgradeModalOpen || this.modalMode !== 'relic') return;
    if (performance.now() < this.modalUnlockAt) return;
    this.hideUpgradeModal();
    this.callbacks.onSelectRelic(id);
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (this.isUpgradeModalOpen) {
      if (this.modalMode === 'relic') {
        if (event.key === '1' && this.currentRelicOptions[0]) {
          this.selectRelic(this.currentRelicOptions[0].id);
        } else if (event.key === '2' && this.currentRelicOptions[1]) {
          this.selectRelic(this.currentRelicOptions[1].id);
        } else if (event.key === '3' && this.currentRelicOptions[2]) {
          this.selectRelic(this.currentRelicOptions[2].id);
        }
        return;
      }

      if (event.key === '1' && this.currentOptions[0]) {
        this.selectUpgrade(this.currentOptions[0].id);
      } else if (event.key === '2' && this.currentOptions[1]) {
        this.selectUpgrade(this.currentOptions[1].id);
      } else if (event.key === '3' && this.currentOptions[2]) {
        this.selectUpgrade(this.currentOptions[2].id);
      } else if (event.code === 'KeyR') {
        this.requestReroll();
      }
      return;
    }

    if (event.code === 'Escape' && this.isShrineModalOpen) {
      this.closeShrineModal();
      return;
    }

    if (event.code === 'Escape' || event.code === 'KeyP') {
      if (this.lastPhase === 'playing' || this.lastPhase === 'paused') {
        this.callbacks.onPauseToggle();
      }
      return;
    }

    if (event.code === 'KeyM') {
      this.callbacks.onMuteToggle();
      return;
    }

    if (event.code === 'Space' || event.code === 'Enter') {
      if (event.target instanceof HTMLButtonElement) {
        return;
      }
      if (this.isShrineModalOpen) {
        return;
      }
      const showcaseModal = document.getElementById('showcase-modal');
      if (showcaseModal && !showcaseModal.classList.contains('hidden')) {
        return;
      }

      if (this.lastPhase === 'start') {
        this.callbacks.onStart();
      } else if (this.lastPhase === 'gameover') {
        this.callbacks.onRestart();
      } else if (
        this.lastPhase === 'biomeClear' &&
        performance.now() >= this.modalUnlockAt
      ) {
        this.callbacks.onAdvanceBiome();
      } else if (
        this.lastPhase === 'victory' &&
        performance.now() >= this.modalUnlockAt
      ) {
        this.callbacks.onEnterEndless();
      }
    }
  };

  private requireEl(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) {
      throw new Error(`Missing required HUD element #${id}`);
    }
    return el;
  }
}

import * as THREE from 'three';
import {
  buildEnemyRigForBiome,
  buildHeroRigForBiome,
  type CharacterRig,
} from '../entities/models';
import {
  ACTIVE_BIOMES,
  getBiomeConfig,
  type BiomeConfig,
} from '../game/biomes';
import { PALETTE, SHOWCASE_ROSTER } from '../game/constants';
import type { BiomeId, ShowcaseCharacterId } from '../game/types';

interface BiomeShowcaseEntry {
  id: ShowcaseCharacterId;
  name: string;
  role: string;
  faction: string;
  accent: string;
  description: string;
  stats: string;
}

const BIOME_TAB_LABELS: Record<BiomeId, string> = {
  desert: 'Desert',
  tundra: 'Tundra',
  rainforest: 'Rainforest',
  alpine: 'Alpine',
  volcanic: 'Volcanic',
  waterworld: 'Waterworld',
};

const PEDESTAL_STONE_COLORS: Record<BiomeId, number> = {
  desert: PALETTE.arena,
  tundra: 0xb4d4e8,
  rainforest: 0x45634e,
  alpine: 0x8ea2b3,
  volcanic: 0x36262a,
  waterworld: 0x265d73,
};

const BIOME_SHOWCASE_ROSTERS: Record<BiomeId, BiomeShowcaseEntry[]> = {
  desert: SHOWCASE_ROSTER,
  tundra: [
    {
      id: 'hero',
      name: 'Frost Warden',
      role: 'Glacial Ice-Skater • Frost Lances',
      faction: 'Hero',
      accent: '#63D5F5',
      description:
        'Glides smoothly across frozen basins on crystalline skates, loosing piercing Frost Lances that chill enemies and shatter on kill while a faceted Permafrost Aegis absorbs incoming blows.',
      stats: 'HP 5  •  Skating Glide  •  Frost Lances & Frost Aegis',
    },
    {
      id: 'raider',
      name: 'Frost Wraith',
      role: 'Glacial Phantom Chaser',
      faction: 'Tundra Foe',
      accent: '#7EC8E3',
      description:
        'Rime-cloaked snow phantom drifting relentlessly over the ice in tattered glacial robes with piercing frost-blue eyes.',
      stats: 'HP 2  •  Speed 3.4  •  Relentless Chaser',
    },
    {
      id: 'jackal',
      name: 'Dire Ice-Wolf',
      role: 'Glacial Pack Hunter',
      faction: 'Tundra Beast',
      accent: '#9AE6FF',
      description:
        'Swift crystalline frost-wolf hunting in packs of 2–3, leaving icy mist trails as it flanks across slick tundra avenues.',
      stats: 'HP 1  •  Speed 5.3  •  Hunts in Packs (2–3)',
    },
    {
      id: 'viper',
      name: 'Cryo-Wyrm',
      role: 'Weaving Ice Serpent',
      faction: 'Tundra Beast',
      accent: '#54E0C8',
      description:
        'Iridescent frost serpent with a flared ice-crest hood that weaves through the snow in tight sinusoidal strikes.',
      stats: 'HP 2  •  Speed 4.6  •  S-Curve Ambush',
    },
    {
      id: 'scorpion',
      name: 'Permafrost Stalker',
      role: 'Crystalline Lunge Arachnid',
      faction: 'Tundra Beast',
      accent: '#4FB4D8',
      description:
        'Glacial-armored frost arachnid with jagged ice pincers and a glowing cryo-stinger that telegraphs rapid lunges.',
      stats: 'HP 5  •  Speed 3.1  •  Telegraphed Lunge',
    },
    {
      id: 'juggernaut',
      name: 'Glacial Sentinel',
      role: 'Frost-Shield Charger',
      faction: 'Tundra Foe',
      accent: '#78A8D8',
      description:
        'Towering glacier-armored temple guardian carrying an embossed ice-bulwark shield and war-maul for heavy charges.',
      stats: 'HP 8  •  Speed 2.4  •  Shield-Bash Charge',
    },
    {
      id: 'acolyte',
      name: 'Aurora Seer',
      role: 'Ranged Frost-Bolt Mystic',
      faction: 'Tundra Foe',
      accent: '#6EF2E4',
      description:
        'Levitating boreal mystic crowned by a shimmering aurora halo, channeling long-range frost bolts along telegraphed lanes.',
      stats: 'HP 3  •  Speed 2.8  •  Telegraphed Frost Bolts',
    },
    {
      id: 'warlord',
      name: 'Glacier Jotunn',
      role: 'Tundra Biome Lord • Runic Halos',
      faction: 'Biome Lord',
      accent: '#82ECFF',
      description:
        'Colossal frost sovereign encircled by spinning glacial rune halos. Shatters the ice with radial shockwaves and summons Dire Ice-Wolf packs at 50% HP.',
      stats: 'HP 30+  •  Wave 5 & 10 Boss  •  Opens Realm Portal',
    },
  ],
  rainforest: [
    {
      id: 'hero',
      name: 'Canopy Stalker',
      role: 'Jade Mask Nomad • Ricochet Chakrams',
      faction: 'Hero',
      accent: '#46C992',
      description:
        'Agile emerald-feathered ruin nomad throwing spinning Thorn Chakrams that ricochet across foes and inflict Venom DoT, guarded by barbed Bramble Vines and Spore Bursts.',
      stats: 'HP 5  •  Nimble Biped  •  Ricochet Chakrams & Venom',
    },
    {
      id: 'raider',
      name: 'Vine Wraith',
      role: 'Canopy Phantom Chaser',
      faction: 'Canopy Foe',
      accent: '#3CC47A',
      description:
        'Moss-draped jungle wraith entwined in glowing creeping vines, stalking swiftly beneath the emerald canopy.',
      stats: 'HP 2  •  Speed 3.4  •  Relentless Chaser',
    },
    {
      id: 'jackal',
      name: 'Canopy Panther',
      role: 'Jungle Pack Hunter',
      faction: 'Canopy Beast',
      accent: '#5DE89E',
      description:
        'Sleek jade-marked jungle stalker dashing in packs of 2–3 through overgrown temple arches to corner prey.',
      stats: 'HP 1  •  Speed 5.3  •  Hunts in Packs (2–3)',
    },
    {
      id: 'viper',
      name: 'Emerald Boa',
      role: 'Weaving Venom Serpent',
      faction: 'Canopy Beast',
      accent: '#78F088',
      description:
        'Gilded emerald temple serpent with bioluminescent dorsal scales weaving rapidly between banyan roots.',
      stats: 'HP 2  •  Speed 4.6  •  S-Curve Ambush',
    },
    {
      id: 'scorpion',
      name: 'Jade Mantis',
      role: 'Ambush Lunge Predator',
      faction: 'Canopy Beast',
      accent: '#9AE85E',
      description:
        'Razor-scythe emerald mantis poised on mossy plinths before launching lightning-fast telegraphed strikes.',
      stats: 'HP 5  •  Speed 3.1  •  Telegraphed Lunge',
    },
    {
      id: 'juggernaut',
      name: 'Moss Golem Sentinel',
      role: 'Overgrown Shield Charger',
      faction: 'Canopy Foe',
      accent: '#68B872',
      description:
        'Ancient moss-clad stone colossus wielding a vine-bound temple shield and jade totem club for unstoppable charges.',
      stats: 'HP 8  •  Speed 2.4  •  Shield-Bash Charge',
    },
    {
      id: 'acolyte',
      name: 'Spore Shaman',
      role: 'Ranged Venom-Bolt Mystic',
      faction: 'Canopy Foe',
      accent: '#72F59A',
      description:
        'Levitating canopy mystic wearing a carved floral mask and halo of glowing spores, firing emerald bolts from afar.',
      stats: 'HP 3  •  Speed 2.8  •  Telegraphed Spore Bolts',
    },
    {
      id: 'warlord',
      name: 'Overgrowth Titan',
      role: 'Rainforest Biome Lord • Runic Halos',
      faction: 'Biome Lord',
      accent: '#54E89B',
      description:
        'Towering emerald temple sovereign ringed by counter-rotating jade script halos. Slams its root-scepter for seismic shockwaves and summons Canopy Panthers at 50% HP.',
      stats: 'HP 30+  •  Wave 5 & 10 Boss  •  Opens Realm Portal',
    },
  ],
  alpine: [
    {
      id: 'hero',
      name: 'Gale Strider',
      role: 'Wind-Ribbon Nomad • Chain Lightning',
      faction: 'Hero',
      accent: '#6EC8FF',
      description:
        'Winged-mask summit traveler trailing twin wind ribbons, hurling electrified Storm Spears that arc 3D Chain Lightning while a Zephyr Gust Barrier deflects incoming shots.',
      stats: 'HP 5  •  Nimble Biped  •  Chain Lightning & Gust Deflect',
    },
    {
      id: 'raider',
      name: 'Cloud-Wraith',
      role: 'Storm-Mist Phantom Chaser',
      faction: 'Alpine Foe',
      accent: '#82C8F5',
      description:
        'Tattered storm-slate phantom swept down from alpine ridges with crackling white eyes and drifting mist sleeves.',
      stats: 'HP 2  •  Speed 3.4  •  Relentless Chaser',
    },
    {
      id: 'jackal',
      name: 'Gale Wolf Spirit',
      role: 'Summit Pack Hunter',
      faction: 'Alpine Beast',
      accent: '#9CE0FF',
      description:
        'Silver-slate wind wolf streaked with sky-blue runes, sprinting in coordinated packs of 2–3 across mountain passes.',
      stats: 'HP 1  •  Speed 5.3  •  Hunts in Packs (2–3)',
    },
    {
      id: 'viper',
      name: 'Zephyr Sky-Serpent',
      role: 'Winged Wind Weaver',
      faction: 'Alpine Beast',
      accent: '#72D8FF',
      description:
        'Azure-and-gold winged mountain wyrm gliding on updrafts in swift sinuous curves toward distracted heroes.',
      stats: 'HP 2  •  Speed 4.6  •  S-Curve Ambush',
    },
    {
      id: 'scorpion',
      name: 'Crag Ram-Behemoth',
      role: 'Thunder-Horn Charger',
      faction: 'Alpine Beast',
      accent: '#D8B86A',
      description:
        'Granite-armored summit beast crowned with curved golden ram horns and a crackling lightning tail that locks onto targets before charging.',
      stats: 'HP 5  •  Speed 3.1  •  Telegraphed Lunge',
    },
    {
      id: 'juggernaut',
      name: 'Summit Warden',
      role: 'Winged-Shield Charger',
      faction: 'Alpine Foe',
      accent: '#98C4E8',
      description:
        'Granite-and-gold robed mountain sentinel armed with a gilded Winged Kite Shield and crackling Storm Halberd.',
      stats: 'HP 8  •  Speed 2.4  •  Shield-Bash Charge',
    },
    {
      id: 'acolyte',
      name: 'Storm-Chime Seer',
      role: 'Ranged Sky-Bolt Mystic',
      faction: 'Alpine Foe',
      accent: '#8AE2FF',
      description:
        'Levitating crescent-masked mystic wielding a golden Wind-Chime Staff that channels piercing sky-lightning bolts.',
      stats: 'HP 3  •  Speed 2.8  •  Telegraphed Sky Bolts',
    },
    {
      id: 'warlord',
      name: 'Sky Sovereign',
      role: 'Alpine Biome Lord • Winged Monarch',
      faction: 'Biome Lord',
      accent: '#7ED4FF',
      description:
        'Radiant winged tempest monarch bearing a 5-ray crown and crackling Lightning Scepter. Unleashes cyclone shockwaves and calls Gale Wolf packs at 50% HP.',
      stats: 'HP 30+  •  Wave 5 & 10 Boss  •  Opens Realm Portal',
    },
  ],
  volcanic: [
    {
      id: 'hero',
      name: 'Ashen Forgemaster',
      role: 'Ember-Mask Nomad • Magma Orbs',
      faction: 'Hero',
      accent: '#FF6B3D',
      description:
        'Obsidian-cloaked caldera nomad wielding a molten Forge Staff that hurls explosive Magma Orbs leaving scorching lava pools, wrapped in Obsidian Bulwark plates & Cinder Aura.',
      stats: 'HP 5  •  Biped Forgemaster  •  Magma Splash & Cinder Aura',
    },
    {
      id: 'raider',
      name: 'Cinder-Wraith',
      role: 'Ashen Phantom Chaser',
      faction: 'Volcanic Foe',
      accent: '#FF7844',
      description:
        'Charred ash-black phantom drifting in glowing ember-frayed robes with blazing orange eyes.',
      stats: 'HP 2  •  Speed 3.4  •  Relentless Chaser',
    },
    {
      id: 'jackal',
      name: 'Magma Hound Spirit',
      role: 'Lava Pack Hunter',
      faction: 'Volcanic Beast',
      accent: '#FF944D',
      description:
        'Obsidian volcanic wolf split by molten lava spine fissures, rushing across the caldera in packs of 2–3.',
      stats: 'HP 1  •  Speed 5.3  •  Hunts in Packs (2–3)',
    },
    {
      id: 'viper',
      name: 'Lava Wyrm',
      role: 'Weaving Molten Serpent',
      faction: 'Volcanic Beast',
      accent: '#FFB047',
      description:
        'Basalt-armored flame serpent flaring a blazing ember hood as it slithers in tight volcanic arcs.',
      stats: 'HP 2  •  Speed 4.6  •  S-Curve Ambush',
    },
    {
      id: 'scorpion',
      name: 'Obsidian Scorch-Stalker',
      role: 'Volcanic Lunge Arachnid',
      faction: 'Volcanic Beast',
      accent: '#E85334',
      description:
        'Volcanic-glass arachnid with molten crescent pincers and a glowing magma stinger orb primed for scorching lunges.',
      stats: 'HP 5  •  Speed 3.1  •  Telegraphed Lunge',
    },
    {
      id: 'juggernaut',
      name: 'Basalt Bulwark',
      role: 'Magma-Shield Charger',
      faction: 'Volcanic Foe',
      accent: '#D96438',
      description:
        'Molten-veined obsidian guardian advancing behind a towering Magma Tower Shield and heavy forge-hammer.',
      stats: 'HP 8  •  Speed 2.4  •  Shield-Bash Charge',
    },
    {
      id: 'acolyte',
      name: 'Pyre Seer',
      role: 'Ranged Ember-Bolt Mystic',
      faction: 'Volcanic Foe',
      accent: '#FF863B',
      description:
        'Levitating soot-and-gold mystic crowned with a horned obsidian mask and spinning molten-orange calligraphic halo.',
      stats: 'HP 3  •  Speed 2.8  •  Telegraphed Ember Bolts',
    },
    {
      id: 'warlord',
      name: 'Obsidian Colossus',
      role: 'Volcanic Biome Lord • Meteor Forge Scepter',
      faction: 'Biome Lord',
      accent: '#FF6B3D',
      description:
        'Towering volcanic titan monarch with jagged molten crown and dual fiery runic halos. Slams its Meteor Forge Scepter and summons Magma Hounds at 50% HP.',
      stats: 'HP 30+  •  Wave 5 & 10 Boss  •  Opens Realm Portal',
    },
  ],
  waterworld: [
    {
      id: 'hero',
      name: 'Pirate Captain & Gilded Sloop',
      role: 'Corsair Vessel • Broadside Cannons',
      faction: 'Hero',
      accent: '#42C8C8',
      description:
        'Masked Corsair Captain at the helm of a gilded golden-sail sloop! Fires twin port & starboard broadside cannonballs plus a swivel bow-chaser, armored by Ironclad Hull Plating and wake-dropped Whirlpool Mines.',
      stats: 'HP 5  •  Naval Steering  •  Broadsides & Whirlpool Mines',
    },
    {
      id: 'raider',
      name: 'Ghost Skiff',
      role: 'Spectral Raider Boat',
      faction: 'Ocean Foe',
      accent: '#5CE2D6',
      description:
        'Haunted sea-skiff with glowing turquoise tattered sails cutting swiftly across open ocean swells.',
      stats: 'HP 2  •  Speed 3.4  •  Relentless Chaser',
    },
    {
      id: 'jackal',
      name: 'Reef Shark Spirit',
      role: 'Swift Ocean Pack Hunter',
      faction: 'Ocean Beast',
      accent: '#6CF0E8',
      description:
        'Bioluminescent coral-finned spirit shark darting in swift hunting packs of 2–3 around your hull.',
      stats: 'HP 1  •  Speed 5.3  •  Hunts in Packs (2–3)',
    },
    {
      id: 'viper',
      name: 'Abyssal Sea-Serpent',
      role: 'Weaving Ocean Leviathan',
      faction: 'Ocean Beast',
      accent: '#38D6B8',
      description:
        'Gilded-fin deep-sea serpent undulating effortlessly across the waves to flank your broadsides.',
      stats: 'HP 2  •  Speed 4.6  •  S-Curve Ambush',
    },
    {
      id: 'scorpion',
      name: 'Armored Crab Hulk',
      role: 'Crushing Lunge Crustacean',
      faction: 'Ocean Beast',
      accent: '#E87E52',
      description:
        'Barnacle-plated giant coral crab snapping massive gilded claws before surging forward in a telegraphed lunge.',
      stats: 'HP 5  •  Speed 3.1  •  Telegraphed Lunge',
    },
    {
      id: 'juggernaut',
      name: 'Ironclad Gunboat',
      role: 'Armored Ramming Frigate',
      faction: 'Ocean Foe',
      accent: '#D4A854',
      description:
        'Heavy bronze-prowed ironclad warship that locks heading and surges ahead in a devastating ramming charge.',
      stats: 'HP 8  •  Speed 2.4  •  Ramming Charge',
    },
    {
      id: 'acolyte',
      name: 'Siren Storm-Weaver',
      role: 'Ranged Tide-Bolt Mystic',
      faction: 'Ocean Foe',
      accent: '#76F4FF',
      description:
        'Levitating pelagic mystic with a shimmering coral halo, firing luminous tide-arcane orbs across the water.',
      stats: 'HP 3  •  Speed 2.8  •  Telegraphed Tide Bolts',
    },
    {
      id: 'warlord',
      name: 'Abyssal Kraken Sovereign',
      role: 'Waterworld Biome Lord • Deep Monarch',
      faction: 'Biome Lord',
      accent: '#4CF2DF',
      description:
        'Towering crowned abyssal sovereign encircled by gilded tidal rune rings and writhing tentacles. Unleashes maelstrom shockwaves and summons Reef Sharks at 50% HP.',
      stats: 'HP 30+  •  Wave 5 & 10 Boss  •  Grand Finale Boss',
    },
  ],
};

export class CharacterShowcase {
  private readonly modal: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly biomeTabsContainer: HTMLElement;
  private readonly nameEl: HTMLElement;
  private readonly roleEl: HTMLElement;
  private readonly factionEl: HTMLElement;
  private readonly descEl: HTMLElement;
  private readonly statsEl: HTMLElement;
  private readonly pillsContainer: HTMLElement;
  private readonly animBtn: HTMLButtonElement;

  private readonly scene: THREE.Scene;
  private readonly sceneBg: THREE.Color;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly turntable = new THREE.Group();
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly pedGeo: THREE.CylinderGeometry;
  private readonly pedMat: THREE.MeshStandardMaterial;
  private readonly trimGeo: THREE.TorusGeometry;
  private readonly trimMat: THREE.MeshStandardMaterial;

  private activeBiomeId: BiomeId = 'desert';
  private currentIndex = 0;
  private currentRig: CharacterRig | null = null;
  private isOpen = false;
  private animateRun = true;
  private rafId = 0;
  private lastTime = 0;
  private dragging = false;
  private lastPointerX = 0;
  private userYaw = 0.35;

  constructor() {
    this.modal = this.requireEl('showcase-modal');
    this.canvas = this.requireEl('showcase-canvas') as HTMLCanvasElement;
    this.biomeTabsContainer = this.requireEl('showcase-biome-tabs');
    this.nameEl = this.requireEl('showcase-name');
    this.roleEl = this.requireEl('showcase-role');
    this.factionEl = this.requireEl('showcase-faction');
    this.descEl = this.requireEl('showcase-desc');
    this.statsEl = this.requireEl('showcase-stats');
    this.pillsContainer = this.requireEl('showcase-pills');
    this.animBtn = this.requireEl('showcase-anim-btn') as HTMLButtonElement;

    this.scene = new THREE.Scene();
    this.sceneBg = new THREE.Color(0x2a2130);
    this.scene.background = this.sceneBg;

    this.camera = new THREE.PerspectiveCamera(40, 1.4, 0.1, 45);
    this.camera.position.set(0, 2.35, 5.1);
    this.camera.lookAt(0, 1.0, 0);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.hemiLight = new THREE.HemisphereLight(0xb59ed6, 0xd49b6a, 1.05);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffd28f, 1.65);
    this.keyLight.position.set(5, 7, 5);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(512, 512);
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x8c87d9, 0.72);
    this.rimLight.position.set(-5, 4, -4);
    this.scene.add(this.rimLight);

    // Sculpted realm display pedestal with biome-tinted glowing rim
    this.pedGeo = new THREE.CylinderGeometry(1.72, 2.02, 0.38, 36);
    this.pedMat = new THREE.MeshStandardMaterial({
      color: PALETTE.arena,
      roughness: 0.84,
      metalness: 0.08,
    });
    const pedestal = new THREE.Mesh(this.pedGeo, this.pedMat);
    pedestal.position.y = -0.19;
    pedestal.receiveShadow = true;
    this.turntable.add(pedestal);

    this.trimGeo = new THREE.TorusGeometry(1.74, 0.058, 8, 40);
    this.trimMat = new THREE.MeshStandardMaterial({
      color: PALETTE.goldPickup,
      emissive: 0xc28624,
      emissiveIntensity: 0.42,
      roughness: 0.3,
      metalness: 0.48,
    });
    const trim = new THREE.Mesh(this.trimGeo, this.trimMat);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 0.0;
    this.turntable.add(trim);

    this.scene.add(this.turntable);

    this.buildBiomeTabs();
    this.buildRosterPills();
    this.applyBiomeStageTheme(getBiomeConfig(this.activeBiomeId));
    this.bindEvents();
  }

  public open(initialIndex = 0, initialBiome?: BiomeId): void {
    if (
      initialBiome &&
      ACTIVE_BIOMES.some((biome) => biome.id === initialBiome)
    ) {
      this.activeBiomeId = initialBiome;
    }

    this.isOpen = true;
    this.modal.classList.remove('hidden');
    this.buildBiomeTabs();
    this.applyBiomeStageTheme(getBiomeConfig(this.activeBiomeId));
    this.buildRosterPills();
    this.selectIndex(initialIndex);
    this.resizeCanvas();
    this.lastTime = performance.now();
    cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame(this.loop);
  }

  public close(): void {
    this.isOpen = false;
    cancelAnimationFrame(this.rafId);
    this.modal.classList.add('hidden');
  }

  public isModalOpen(): boolean {
    return this.isOpen;
  }

  public dispose(): void {
    this.close();
    this.clearCurrentRig();
    window.removeEventListener('resize', this.handleResize);
    this.pedGeo.dispose();
    this.pedMat.dispose();
    this.trimGeo.dispose();
    this.trimMat.dispose();
    this.renderer.dispose();
  }

  private getActiveRoster(): BiomeShowcaseEntry[] {
    return BIOME_SHOWCASE_ROSTERS[this.activeBiomeId] ?? SHOWCASE_ROSTER;
  }

  private buildBiomeTabs(): void {
    this.biomeTabsContainer.innerHTML = '';
    for (const biome of ACTIVE_BIOMES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isActive = biome.id === this.activeBiomeId;
      btn.className = isActive ? 'biome-tab-btn active' : 'biome-tab-btn';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(isActive));
      btn.style.setProperty('--tab-accent', biome.accentHex);
      btn.textContent = BIOME_TAB_LABELS[biome.id] ?? biome.name;
      btn.addEventListener('click', () => this.selectBiome(biome.id));
      this.biomeTabsContainer.appendChild(btn);
    }
  }

  private selectBiome(biomeId: BiomeId): void {
    if (biomeId === this.activeBiomeId) return;
    this.activeBiomeId = biomeId;
    this.buildBiomeTabs();
    this.applyBiomeStageTheme(getBiomeConfig(biomeId));
    this.buildRosterPills();
    this.selectIndex(0);
  }

  private applyBiomeStageTheme(biome: BiomeConfig): void {
    const zenith = new THREE.Color(biome.atmosphere.skyZenith);
    const mid = new THREE.Color(biome.atmosphere.skyMid);
    this.sceneBg.copy(zenith).lerp(mid, 0.38).multiplyScalar(0.75);

    this.hemiLight.color.setHex(biome.atmosphere.hemiSky);
    this.hemiLight.groundColor.setHex(biome.atmosphere.hemiGround);
    this.keyLight.color.setHex(biome.atmosphere.dirColor);
    this.rimLight.color.setHex(biome.atmosphere.rimColor);

    this.pedMat.color.setHex(
      PEDESTAL_STONE_COLORS[biome.id] ?? PALETTE.arena,
    );
    const trimColor =
      biome.id === 'desert' ? PALETTE.goldPickup : biome.atmosphere.accentColor;
    this.trimMat.color.setHex(trimColor);
    this.trimMat.emissive.setHex(trimColor);
    this.trimMat.emissiveIntensity = biome.id === 'desert' ? 0.38 : 0.5;
  }

  private buildRosterPills(): void {
    const roster = this.getActiveRoster();
    this.pillsContainer.innerHTML = '';
    roster.forEach((entry, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'roster-pill';
      btn.textContent = entry.id === 'hero' ? 'Hero' : entry.name.split(' ')[0];
      btn.title = entry.name;
      btn.style.setProperty('--accent', entry.accent);
      btn.addEventListener('click', () => this.selectIndex(idx));
      this.pillsContainer.appendChild(btn);
    });
  }

  private selectIndex(index: number): void {
    const roster = this.getActiveRoster();
    const count = roster.length;
    this.currentIndex = ((index % count) + count) % count;
    const entry = roster[this.currentIndex];

    this.nameEl.textContent = entry.name;
    this.roleEl.textContent = entry.role;
    this.factionEl.textContent = entry.faction.toUpperCase();
    this.factionEl.style.background = entry.accent;
    this.descEl.textContent = entry.description;
    this.statsEl.textContent = entry.stats;

    const pills = this.pillsContainer.querySelectorAll('.roster-pill');
    pills.forEach((pill, i) => {
      pill.classList.toggle('active', i === this.currentIndex);
    });

    this.loadRigFor(entry.id);
    this.userYaw =
      entry.id === 'hero' && this.activeBiomeId === 'waterworld' ? 0.65 : 0.4;
  }

  private loadRigFor(id: ShowcaseCharacterId): void {
    this.clearCurrentRig();

    const rig =
      id === 'hero'
        ? buildHeroRigForBiome(this.activeBiomeId)
        : buildEnemyRigForBiome(this.activeBiomeId, id);
    this.currentRig = rig;
    this.turntable.add(rig.root);

    // Frame Pirate Ship, towering Biome Lords, Sentinels & ships cleanly inside stage
    if (id === 'hero' && this.activeBiomeId === 'waterworld') {
      this.camera.position.set(0, 3.25, 7.6);
      this.camera.lookAt(0, 1.45, 0);
    } else if (id === 'warlord') {
      this.camera.position.set(0, 3.65, 8.4);
      this.camera.lookAt(0, 2.0, 0);
    } else if (id === 'juggernaut') {
      this.camera.position.set(0, 2.75, 6.2);
      this.camera.lookAt(0, 1.25, 0);
    } else if (id === 'acolyte') {
      this.camera.position.set(0, 2.55, 5.6);
      this.camera.lookAt(0, 1.15, 0);
    } else if (
      this.activeBiomeId === 'waterworld' &&
      (id === 'raider' || id === 'scorpion')
    ) {
      this.camera.position.set(0, 2.55, 5.8);
      this.camera.lookAt(0, 0.95, 0);
    } else {
      this.camera.position.set(0, 2.25, 5.1);
      this.camera.lookAt(0, 1.0, 0);
    }
  }

  private clearCurrentRig(): void {
    if (!this.currentRig) return;
    this.turntable.remove(this.currentRig.root);
    this.currentRig.dispose();
    this.currentRig = null;
  }

  private readonly loop = (now: number): void => {
    if (!this.isOpen) return;
    this.rafId = requestAnimationFrame(this.loop);

    const dt = Math.min(0.05, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (!this.dragging) {
      this.userYaw += dt * 0.55;
    }
    this.turntable.rotation.y = this.userYaw;

    if (this.currentRig) {
      const roster = this.getActiveRoster();
      const speed = this.animateRun ? 4.5 : 0;
      const attackPulse =
        this.animateRun && roster[this.currentIndex]?.id === 'hero'
          ? Math.max(0, Math.sin(now * 0.005))
          : 0;
      this.currentRig.updateAnim(speed, dt, attackPulse);
    }

    this.renderer.render(this.scene, this.camera);
  };

  private readonly handleResize = (): void => {
    if (this.isOpen) this.resizeCanvas();
  };

  private resizeCanvas(): void {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(240, Math.round(rect.width));
    const height = Math.max(180, Math.round(rect.height));
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  private bindEvents(): void {
    this.requireEl('showcase-close-btn').addEventListener('click', () => {
      this.close();
    });
    this.requireEl('showcase-prev-btn').addEventListener('click', () => {
      this.selectIndex(this.currentIndex - 1);
    });
    this.requireEl('showcase-next-btn').addEventListener('click', () => {
      this.selectIndex(this.currentIndex + 1);
    });
    this.animBtn.addEventListener('click', () => {
      this.animateRun = !this.animateRun;
      this.animBtn.textContent = this.animateRun ? 'Anim: Active' : 'Anim: Idle';
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.lastPointerX = e.clientX;
      this.canvas.setPointerCapture(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastPointerX;
      this.lastPointerX = e.clientX;
      this.userYaw += dx * 0.012;
    });
    const endDrag = (): void => {
      this.dragging = false;
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);

    window.addEventListener('resize', this.handleResize);
  }

  private requireEl(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) {
      throw new Error(`Missing required showcase element #${id}`);
    }
    return el;
  }
}

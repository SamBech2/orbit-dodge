import * as THREE from 'three';
import { preloadBiomeHeroGlb } from '../entities/glbHeroLoader';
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
import { generateBiomeEnvironmentMap } from '../game/pbrEnvironment';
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
      name: 'Tundra Hunter',
      role: 'Fur-Mantled Nomad • Crystalline Lance',
      faction: 'Hero',
      accent: '#63D5F5',
      description:
        'Cel-shaded arctic warrior-archer in a fur-trimmed cobalt mantle, carving across cracked glacial ice while hurling piercing Frost Lances shielded by a faceted Permafrost Aegis.',
      stats: 'HP 5  •  Skating Glide  •  Frost Lances & Frost Aegis',
    },
    {
      id: 'raider',
      name: 'Frost Goblin',
      role: 'Hunched Icicle-Club Raider',
      faction: 'Tundra Foe',
      accent: '#7EC8E3',
      description:
        'Scrappy frost-skinned arctic goblin with oversized pointed ears, ragged snow-fur tunic, and a jagged icicle club swung recklessly across the lake.',
      stats: 'HP 2  •  Speed 3.4  •  Relentless Chaser',
    },
    {
      id: 'jackal',
      name: 'Snowy Owl Swooper',
      role: 'Airborne Arctic Pack Predator',
      faction: 'Tundra Beast',
      accent: '#9AE6FF',
      description:
        'Wide-winged snowy owl swooping silently in flocks of 2–3 with hooked golden talons and piercing amber eyes.',
      stats: 'HP 1  •  Speed 5.3  •  Swoops in Flocks (2–3)',
    },
    {
      id: 'viper',
      name: 'Glacial Frost-Centipede',
      role: 'Articulated Ice Crawler',
      faction: 'Tundra Beast',
      accent: '#54E0C8',
      description:
        'Segmented ice-armored centipede with crystalline dorsal spines and twin frost mandibles weaving across snowdrifts.',
      stats: 'HP 2  •  Speed 4.6  •  S-Curve Ambush',
    },
    {
      id: 'scorpion',
      name: 'Woolly Snow-Yeti',
      role: 'Horned Glacial Lunge Beast',
      faction: 'Tundra Beast',
      accent: '#4FB4D8',
      description:
        'Hulking broad-shouldered white-furred yeti with curved blue ram horns and massive smashing gorilla fists.',
      stats: 'HP 5  •  Speed 3.1  •  Telegraphed Lunge',
    },
    {
      id: 'juggernaut',
      name: 'Tundra Woolly Mammoth',
      role: 'Tusked Glacial Juggernaut',
      faction: 'Tundra Beast',
      accent: '#78A8D8',
      description:
        'Towering snow-dusted shaggy mammoth swinging its heavy trunk and sweeping colossal curved ivory tusks in unstoppable charges.',
      stats: 'HP 8  •  Speed 2.4  •  Ivory Tusk Charge',
    },
    {
      id: 'acolyte',
      name: 'Ice-Prism Elemental',
      role: 'Floating Glacial Sniper',
      faction: 'Tundra Elemental',
      accent: '#6EF2E4',
      description:
        'Levitating diamond crystal core orbited by spinning glacial shards, channeling long-range frost bolts across the frozen basin.',
      stats: 'HP 3  •  Speed 2.8  •  Telegraphed Frost Bolts',
    },
    {
      id: 'warlord',
      name: 'Frost Giant Ymir',
      role: 'Tundra Biome Lord • Glacial Greataxe',
      faction: 'Biome Lord',
      accent: '#82ECFF',
      description:
        'Colossal Norse frost-giant wearing a jagged icicle crown and braided white beard. Slams a giant crystal greataxe for radial shockwaves and summons Snowy Owls at 50% HP.',
      stats: 'HP 35+  •  Wave 5 & 10 Boss  •  Opens Realm Portal',
    },
  ],
  rainforest: [
    {
      id: 'hero',
      name: 'Canopy Stalker',
      role: 'Jungle Warrior • Ricochet Chakrams',
      faction: 'Hero',
      accent: '#46C992',
      description:
        'Cel-shaded jungle archer clad in emerald-and-gold nomad gear, throwing spinning Thorn Chakrams that ricochet across foes and inflict Venom DoT.',
      stats: 'HP 5  •  Nimble Biped  •  Ricochet Chakrams & Venom',
    },
    {
      id: 'raider',
      name: 'Giant Poison Dart-Frog',
      role: 'Bounding Toxic Amphibian',
      faction: 'Canopy Beast',
      accent: '#3CC47A',
      description:
        'Vibrant cobalt-and-gold rainforest dart-frog leaping forward on muscular haunches with an inflating vocal sac.',
      stats: 'HP 2  •  Speed 3.4  •  Hopping Chaser',
    },
    {
      id: 'jackal',
      name: 'Spotted Jungle Jaguar',
      role: 'Apex Canopy Pack Hunter',
      faction: 'Canopy Beast',
      accent: '#5DE89E',
      description:
        'Lithe golden-ochre jaguar covered in dark rosette spots, prowling and sprinting in packs of 2–3 through mossy jungle clearings.',
      stats: 'HP 1  •  Speed 5.3  •  Hunts in Packs (2–3)',
    },
    {
      id: 'viper',
      name: 'Emerald Tree-Python',
      role: 'Weaving Vine Serpent',
      faction: 'Canopy Beast',
      accent: '#78F088',
      description:
        'Bright emerald-and-gold jungle python with a flared leaf hood and darting crimson tongue slithering through banyan roots.',
      stats: 'HP 2  •  Speed 4.6  •  S-Curve Ambush',
    },
    {
      id: 'scorpion',
      name: 'Giant Jungle Tarantula',
      role: 'Eight-Legged Ambush Spider',
      faction: 'Canopy Beast',
      accent: '#9AE85E',
      description:
        'Massive fuzzy obsidian-and-orange tarantula with 4 glowing ruby eyes and chittering venomous fangs priming rapid lunges.',
      stats: 'HP 5  •  Speed 3.1  •  Telegraphed Lunge',
    },
    {
      id: 'juggernaut',
      name: 'Ancient Living Treant',
      role: 'Orchid-Crowned Bark Colossus',
      faction: 'Canopy Guardian',
      accent: '#68B872',
      description:
        'Towering mossy tree colossus with gnarled root legs, glowing emerald knot-eyes, orchid blossoms, and heavy branch-club fists.',
      stats: 'HP 8  •  Speed 2.4  •  Root-Smash Charge',
    },
    {
      id: 'acolyte',
      name: 'Spore Pitcher-Plant',
      role: 'Carnivorous Acid Sniper',
      faction: 'Canopy Flora',
      accent: '#72F59A',
      description:
        'Hovering crimson-petaled pitcher flower brimming with glowing acid nectar and orbited by toxic pollen spores.',
      stats: 'HP 3  •  Speed 2.8  •  Telegraphed Spore Bolts',
    },
    {
      id: 'warlord',
      name: 'Quetzal Canopy Dragon',
      role: 'Rainforest Biome Lord • Feathered Serpent',
      faction: 'Biome Lord',
      accent: '#54E89B',
      description:
        'Majestic jade-and-crimson feathered Mesoamerican dragon crowned with golden sun plumes. Unleashes seismic shockwaves and summons Jungle Jaguars at 50% HP.',
      stats: 'HP 35+  •  Wave 5 & 10 Boss  •  Opens Realm Portal',
    },
  ],
  alpine: [
    {
      id: 'hero',
      name: 'Gale Strider',
      role: 'Highland Scout • Chain Lightning Spear',
      faction: 'Hero',
      accent: '#6EC8FF',
      description:
        'Cel-shaded highland warrior in cobalt-and-ivory mountain gear hurling electrified Storm Spears that arc 3D Chain Lightning while Zephyr Gusts deflect incoming shots.',
      stats: 'HP 5  •  Nimble Biped  •  Chain Lightning & Gust Deflect',
    },
    {
      id: 'raider',
      name: 'Winged Stone Gargoyle',
      role: 'Granite Bat-Winged Chaser',
      faction: 'Alpine Foe',
      accent: '#82C8F5',
      description:
        'Crouched moss-dusted granite gargoyle swooping off summit ruins with sculpted bat wings and glowing sapphire eyes.',
      stats: 'HP 2  •  Speed 3.4  •  Relentless Chaser',
    },
    {
      id: 'jackal',
      name: 'Golden Mountain Eagle',
      role: 'Soaring Highland Predator',
      faction: 'Alpine Beast',
      accent: '#9CE0FF',
      description:
        'Broad-winged golden alpine eagle with white crown feathers and hooked beak diving in flocks of 2–3 across wildflower meadows.',
      stats: 'HP 1  •  Speed 5.3  •  Swoops in Flocks (2–3)',
    },
    {
      id: 'viper',
      name: 'Alpine Wind-Wisp',
      role: 'Ethereal Gale Ribbon',
      faction: 'Alpine Spirit',
      accent: '#72D8FF',
      description:
        'Floating cloud-headed storm spirit wearing a brass wind-chime collar, weaving swiftly through mountain updrafts.',
      stats: 'HP 2  •  Speed 4.6  •  S-Curve Ambush',
    },
    {
      id: 'scorpion',
      name: 'Armored Mountain Ibex',
      role: 'Scimitar-Horned Cliff Ram',
      faction: 'Alpine Beast',
      accent: '#D8B86A',
      description:
        'Stout alpine ibex armored in bronze barding with colossal ridged backward-sweeping horns ready for headlong lunges.',
      stats: 'HP 5  •  Speed 3.1  •  Telegraphed Horn Lunge',
    },
    {
      id: 'juggernaut',
      name: 'Crag Stone Troll',
      role: 'Boulder-Backed Mountain Brute',
      faction: 'Alpine Giant',
      accent: '#98C4E8',
      description:
        'Hulking mossy granite troll swinging an entire uprooted pine tree trunk as a colossal mountain club.',
      stats: 'HP 8  •  Speed 2.4  •  Pine-Club Charge',
    },
    {
      id: 'acolyte',
      name: 'Storm-Bell Shrine',
      role: 'Levitating Pagoda Bell',
      faction: 'Alpine Construct',
      accent: '#8AE2FF',
      description:
        'Floating gilded bronze storm bell beneath a slate alpine roof, orbited by crackling sky spheres that fire lightning bolts.',
      stats: 'HP 3  •  Speed 2.8  •  Telegraphed Sky Bolts',
    },
    {
      id: 'warlord',
      name: 'Royal Storm Griffin',
      role: 'Alpine Biome Lord • Winged Lion-Eagle',
      faction: 'Biome Lord',
      accent: '#7ED4FF',
      description:
        'Regal mountain boss uniting golden lion hindquarters, crisp white eagle plumage, and towering storm-blue wings. Calls Golden Eagles at 50% HP.',
      stats: 'HP 35+  •  Wave 5 & 10 Boss  •  Opens Realm Portal',
    },
  ],
  volcanic: [
    {
      id: 'hero',
      name: 'Ashen Forgemaster',
      role: 'Obsidian Warrior • Explosive Magma Orbs',
      faction: 'Hero',
      accent: '#FF6B3D',
      description:
        'Cel-shaded caldera warrior in charred obsidian-and-crimson gear wielding a molten Forge Staff that hurls explosive Magma Orbs leaving scorching lava pools.',
      stats: 'HP 5  •  Biped Forgemaster  •  Magma Splash & Cinder Aura',
    },
    {
      id: 'raider',
      name: 'Cackling Fire Imp',
      role: 'Horned Trident Demon',
      faction: 'Volcanic Foe',
      accent: '#FF7844',
      description:
        'Nimble crimson devil-imp with swept obsidian horns, glowing ember belly, barbed tail, and a blazing volcanic pitchfork.',
      stats: 'HP 2  •  Speed 3.4  •  Relentless Chaser',
    },
    {
      id: 'jackal',
      name: 'Bouncing Lava-Slime',
      role: 'Molten Magma Blob',
      faction: 'Volcanic Beast',
      accent: '#FF944D',
      description:
        'Squishy glowing magma slime studded with floating basalt crust chunks, bounding across the caldera in swarms of 2–3.',
      stats: 'HP 1  •  Speed 5.3  •  Bounds in Swarms (2–3)',
    },
    {
      id: 'viper',
      name: 'Magma Salamander',
      role: 'Fire-Crested Lava Lizard',
      faction: 'Volcanic Beast',
      accent: '#FFB047',
      description:
        'Charcoal-scaled volcanic fire-lizard with blazing orange dorsal spikes scurrying in sinuous arcs over cracked basalt.',
      stats: 'HP 2  •  Speed 4.6  •  S-Curve Ambush',
    },
    {
      id: 'scorpion',
      name: 'Obsidian Rhino-Beetle',
      role: 'Flaming-Horned Scarab Tank',
      faction: 'Volcanic Beast',
      accent: '#E85334',
      description:
        'Heavily armored glossy obsidian beetle brandishing a colossal curved molten rhinoceros horn for armored charges.',
      stats: 'HP 5  •  Speed 3.1  •  Telegraphed Horn Lunge',
    },
    {
      id: 'juggernaut',
      name: 'Molten Magma Golem',
      role: 'Furnace-Cored Basalt Titan',
      faction: 'Volcanic Elemental',
      accent: '#D96438',
      description:
        'Colossal volcanic titan built from cracked basalt boulders fused around a blinding molten furnace core and flaming slam fists.',
      stats: 'HP 8  •  Speed 2.4  •  Magma-Fist Charge',
    },
    {
      id: 'acolyte',
      name: 'Ember-Eye Beholder',
      role: 'Floating Flame-Stalk Orb',
      faction: 'Volcanic Aberration',
      accent: '#FF863B',
      description:
        'Levitating charred basalt sphere with a gigantic blazing central eye and 5 writhing ember eyestalks firing molten sniper bolts.',
      stats: 'HP 3  •  Speed 2.8  •  Telegraphed Ember Bolts',
    },
    {
      id: 'warlord',
      name: 'Inferno Magma Dragon',
      role: 'Volcanic Biome Lord • Obsidian Wyrm',
      faction: 'Biome Lord',
      accent: '#FF6B3D',
      description:
        'Colossal horned volcanic dragon with jagged crimson-and-lava wings and glowing furnace chest. Unleashes caldera shockwaves and summons Lava-Slimes at 50% HP.',
      stats: 'HP 35+  •  Wave 5 & 10 Boss  •  Opens Realm Portal',
    },
  ],
  waterworld: [
    {
      id: 'hero',
      name: 'Corsair Captain & Gilded Sloop',
      role: 'Pirate Helmsman • Twin Broadside Cannons',
      faction: 'Hero',
      accent: '#42C8C8',
      description:
        'Tricorn-hatted Concept 2B Corsair Captain steering a cel-shaded gilded crimson-sail pirate sloop! Fires twin port & starboard broadside cannon salvos and drops Whirlpool Sea Mines.',
      stats: 'HP 5  •  Naval Steering  •  Broadsides & Whirlpool Mines',
    },
    {
      id: 'raider',
      name: 'Corsair Boarding Skiff',
      role: 'Oared Skull-Sail Rowboat',
      faction: 'Ocean Foe',
      accent: '#5CE2D6',
      description:
        'Nimble dark-timber rival pirate skiff rowing swiftly toward your hull behind a jagged iron prow ram and black skull sail.',
      stats: 'HP 2  •  Speed 3.4  •  Relentless Chaser',
    },
    {
      id: 'jackal',
      name: 'Reef Hammerhead Shark',
      role: 'Swift Ocean Pack Predator',
      faction: 'Ocean Beast',
      accent: '#6CF0E8',
      description:
        'Sleek slate-blue hammerhead shark slicing through tropical swells with tall dorsal fin and wide T-shaped snout in packs of 2–3.',
      stats: 'HP 1  •  Speed 5.3  •  Hunts in Packs (2–3)',
    },
    {
      id: 'viper',
      name: 'Electric Sea-Serpent',
      role: 'Voltaic Ocean Leviathan',
      faction: 'Ocean Beast',
      accent: '#38D6B8',
      description:
        'Emerald-scaled ocean serpent crowned with crackling yellow electric fins undulating across open swells.',
      stats: 'HP 2  •  Speed 4.6  •  S-Curve Ambush',
    },
    {
      id: 'scorpion',
      name: 'Armored Hermit-Crab',
      role: 'Conch-Shelled Pincer Hulk',
      faction: 'Ocean Beast',
      accent: '#E87E52',
      description:
        'Colossal crimson reef crab hauling a towering spiral golden conch shell and waving giant snapping pincers.',
      stats: 'HP 5  •  Speed 3.1  •  Telegraphed Lunge',
    },
    {
      id: 'juggernaut',
      name: 'Red-Sail Enemy Brigantine',
      role: 'Twin-Masted Pirate Warship',
      faction: 'Ocean Warship',
      accent: '#D4A854',
      description:
        'Towering dark-hulled rival warship flying crimson battle sails behind a jagged iron prow ram and triple broadside gunports.',
      stats: 'HP 8  •  Speed 2.4  •  Ramming Charge',
    },
    {
      id: 'acolyte',
      name: 'Storm-Jellyfish',
      role: 'Bioluminescent Tide Sniper',
      faction: 'Ocean Beast',
      accent: '#76F4FF',
      description:
        'Floating luminous violet-and-cyan jellyfish pulsing above the surf with 6 trailing electric tentacles firing arcane tide orbs.',
      stats: 'HP 3  •  Speed 2.8  •  Telegraphed Tide Bolts',
    },
    {
      id: 'warlord',
      name: 'Abyssal Kraken',
      role: 'Waterworld Biome Lord • Eight-Armed Terror',
      faction: 'Biome Lord',
      accent: '#4CF2DF',
      description:
        'Colossal deep-crimson squid monarch with glowing amber eyes and 8 massive writhing sucker tentacles. Triggers tidal shockwaves and summons Hammerhead Sharks at 50% HP.',
      stats: 'HP 35+  •  Wave 5 & 10 Boss  •  Grand Finale Boss',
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
  private showcaseAttackTimer = 0.4;
  private showcaseEnvTarget: THREE.WebGLRenderTarget | null = null;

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

    this.hemiLight = new THREE.HemisphereLight(0xb59ed6, 0xd49b6a, 1.15);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffd28f, 1.85);
    this.keyLight.position.set(5, 7, 5);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.bias = -0.0004;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x8c87d9, 0.85);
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
    preloadBiomeHeroGlb('desert');
    preloadBiomeHeroGlb('tundra');
    preloadBiomeHeroGlb('rainforest');
    preloadBiomeHeroGlb('alpine');
    preloadBiomeHeroGlb('volcanic');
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
    if (this.showcaseEnvTarget) {
      this.showcaseEnvTarget.dispose();
      this.showcaseEnvTarget = null;
    }
    this.scene.environment = null;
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

    if (this.showcaseEnvTarget) {
      this.showcaseEnvTarget.dispose();
    }
    this.showcaseEnvTarget = generateBiomeEnvironmentMap(this.renderer, biome);
    this.scene.environment = this.showcaseEnvTarget.texture;
    this.scene.environmentIntensity = 1.1;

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
      const isHero = roster[this.currentIndex]?.id === 'hero';
      const speed = this.animateRun ? 4.5 : 0;
      let attackPulse = 0;
      if (this.animateRun && isHero) {
        attackPulse = Math.max(0, Math.sin(now * 0.005));
        this.showcaseAttackTimer -= dt;
        if (this.showcaseAttackTimer <= 0) {
          this.showcaseAttackTimer = 1.25;
          this.currentRig.triggerAttack?.();
        }
      }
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

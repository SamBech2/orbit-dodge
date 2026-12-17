# Sunstone Arena — Game Design Document

## 1. Overview
- **Title:** Sunstone Arena
- **Genre:** Top-down 3D Golden Hour Fantasy / Medieval / Desert survival arena
- **Target Stack:** Vite + TypeScript (vanilla-ts) + Three.js (custom GLSL desert terrain shader, vertex-animated flowing cloth & Fresnel rim shaders, sculpted minimalist robed character rigs)

## 2. Visual Direction & Monumental Desert Canyon (`radius = 48`)
Golden Hour Desert Fantasy (*Journey* / *Monument Valley* mood) with a painted sunset sky dome, giant low glowing desert sun, twilight-indigo rim contrast, and custom GLSL desert terrain shading:

- **Grand Playable Arena (`radius = 48`, 100% solid watertight colliders):**
  - **Sunken Central Sun-Dial Plaza:** Golden inlaid compass medallion ringed by flickering bronze torch braziers.
  - **4 Grand Broken Sandstone Archways:** Tall cracked overhead lintels with fluttering crimson-and-gold tapestries and watertight plinth colliders.
  - **6 Crumbling Low Temple Walls:** Carved golden sun-hieroglyph relief bands with rubble strictly bounded inside solid oriented wall colliders.
  - **Oasis Sanctuary:** Shimmering turquoise pool with shoreline foam, river stones, reeds, periodic **Oasis Healing Lotus** blooms, and 3 swaying date palms with solid trunk colliders.
  - **8 Grand Rim Portal Archways:** Sandstone portal shrines with carved obelisk pillars, twin mini-braziers, swirling glowing arcane vortex discs, and surging runic ground pads.
- **Exterior Desert Canyon Valley & Monumental Landmarks:**
  - **Custom GLSL Golden Hour Desert Terrain Shader:** World-space wind-carved sand ripples, sparkly *Journey*-style sun-glint speculars on sunlit dune crests, slope/elevation stratified terracotta canyon rock, and seamless Golden Hour horizon fog.
  - **Petra-Style Rock-Cut Cliffside Temples:** 3 carved sandstone temple facades embedded into canyon cliff faces with columns, gold friezes, and glowing amber doorways.
  - **Ruined Aqueducts with Animated Cascading Sand-Falls:** Multi-arch sandstone aqueducts pouring shimmering animated sand curtains into mist clouds below.
  - **Shimmering Winding Canyon River & Colossal Half-Buried Statues:** Animated turquoise canyon river curving through the eastern valley beside half-buried desert guardian colossi, pyramids, Citadel, and circling desert hawks.

## 3. Minimalist Robed Figures & Symbolic Masks (*Journey* Art Direction)
All characters share a unified mythic desert aesthetic driven by sleek elongated robes, vertex-animated billowing cloth & Golden Hour Fresnel rim shaders (`src/entities/clothShader.ts`), symbolic geometric masks, and luminous golden runes:

- **Playable Hero — Dune Ranger (Sun-Cloak Nomad):**
  - Elongated crimson-and-gold embroidered ceremonial cloak (`LatheGeometry` + vertex wind billowing), pointed crimson hood framing an ivory-and-gold **symbolic mask** with luminous white eyes, and a **10-segment flowing rune-embroidered scarf**.
  - **Ethereal Sun-Bow & Aim-While-Running:** Upper torso twists smoothly toward the locked enemy while striding, drawing a radiant glowing golden Sun-Bow that looses luminous light-streaked Sun-Arrows.
- **7 Mythic Desert Foes & Spirits:**
  1. **Sand-Wraith Raider** *(Twilight Wraith Nomad)* — Hooded twilight-indigo phantom gliding in jagged, wind-rippled tattered robes with haunting white pinpoint eyes.
  2. **Dune Jackal** *(Shadow-Jackal Spirit, packs of 2–3)* — Sleek obsidian spirit hound inlaid with glowing golden spine runes and trailing golden wisps.
  3. **Sand-Viper** *(Gilded Mirage Wyrm)* — Obsidian-turquoise spirit serpent crowned with a golden sun-crest hood weaving in swift S-curves.
  4. **Giant Desert Scorpion** *(Obsidian Relic Stalker + HP bar)* — Gold-inlaid obsidian arachnid with crescent pincers, radiant amber stinger, and crimson telegraphed lunge.
  5. **Brass Juggernaut** *(Sanctum Sentinel + HP bar)* — Tall robed temple guardian behind a geometric gold mask and towering embossed Sun-Shield with a telegraphed **Shield-Bash Charge**.
  6. **Sun-Cult Acolyte** *(Astral Seer)* — Levitating sapphire-and-gold mystic with a horned ivory solar mask, spinning calligraphic astral halo, and Solar Staff.
  7. **Pharaoh Warlord** *(Golden Sovereign Colossus, every 5 waves + HP bar)* — Towering levitating sandstone-and-gold monarch encircled by **two monumental counter-rotating glowing calligraphic script halos**, slamming its Sun-Scepter for radial shockwaves, summoning Shadow-Jackals at 50% HP, and dropping a **Pharaoh Relic Chest**.
- **Smart Obstacle-Avoidance Steering:** All enemies compute tangential avoidance vectors around temple walls, arch pillars, braziers, and oasis palms so they flow smoothly around cover without snagging.
- **3D Character Showcase:** Inspect the Dune Ranger and all 7 foes up close from the Start screen on a Golden Hour pedestal with 360° drag and Active/Idle toggle.

## 4. Deeper Combat Loop, Events & Weapon Evolutions
- **Combo / Kill-Streak & Sunstone Fever:** Chaining kills ramps a decaying score multiplier (`×2`–`×5`); reaching a 12+ kill streak ignites **Sunstone Fever** (+30% fire rate & golden HUD glow). Taking damage resets the streak.
- **Interactive Arena Props & Events:**
  - **Explosive Sunstone Urns:** Shoot glowing terracotta amphorae to detonate fiery AoE blasts & chain reactions across enemy waves.
  - **Oasis Healing Lotus:** Periodically blooms in the Oasis Sanctuary for `+1 HP` and a temporary speed surge.
  - **Pharaoh's Treasure Relic Chest:** Dropped by defeated Warlords; collecting it awards an instant **double upgrade** (2 back-to-back picks).
- **Weapon Evolution Synergies:**
  - **Solar Rain Volley** *(Fire Rate Lv 3+ & Multi-Shot Lv 2+)* — Unleashes +2 blazing wide-arc crimson-gold Sun-Arrows per volley.
  - **Blazing Orbit Chakrams** *(Orbiting Shield Lv 2+ & Sunstone Nova Lv 2+)* — Evolves shields into fast-spinning golden chakram rings dealing 2× damage.
- **Controls:** One-thumb floating virtual joystick (mobile) + `WASD`/Arrows (desktop), auto-aim & auto-fire, chargeable **Sunstone Beacon** with healing shockwave, Pause/Mute HUD controls, and Warm Golden Hour Fantasy UI.

## 5. Multi-Biome Expansion (6 Active Realms, 6-Biome Showcase & Procedural Audio)
Players can choose their starting realm live on the Start Screen across a responsive 6-realm selector (with instant 3D arena & hero preview and persistent `★ CLEARED` badges) or progress sequentially across all **6 active realms** with full build & rank carry-over:

1. **Sunstone Desert** *(Dune Ranger • Pharaoh Warlord)*:
   - Golden Hour sandstone ruins, `biped` locomotion, auto-aiming **Sun-Arrows** (*Solar Rain Volley* evolution), **Orbiting Sun-Shields** & **Sunstone Nova** (*Blazing Orbit Chakrams* evolution), **Explosive Sunstone Urns**, and **Oasis Healing Lotus** blooms in the NW oasis.
2. **Frozen Tundra** *(Frost Warden • Glacier Jotunn)*:
   - Aurora-lit glacial basin with custom snow/diamond-dust GLSL terrain shader, crystalline ice archways, glacier ridges, snow-laden pines, and animated Aurora Borealis curtains.
   - Fluid `skating` glide locomotion, piercing **Frost Lances** that chill foes and shatter into 3 radial ice splinters on kill, recharging **Frost Aegis** cryo-barrier (absorbs a hit & shatters to chill nearby enemies while preserving combo), **Cryo Crystals** (frost blasts), and a steaming NE **Thermal Hot-Spring** sanctuary that charges restoration while standing inside.
3. **Dense Rainforest** *(Canopy Stalker • Overgrowth Titan)*:
   - Sunbeam-dappled emerald canopy ruins with mossy stepped temple terraces, giant banyan trees, glowing jade spirit braziers, firefly canopy ambience, and a bioluminescent SE jungle pool.
   - Agile `biped` locomotion, spinning **Ricochet Thorn Chakrams** that bounce between foes and inflict **Venom DoT** (*Swarm Tempest* evolution), orbiting **Bramble Vines** & toxic **Spore Burst** (*Venom Crown* evolution), **Volatile Spore Bulbs** (venom blasts), and sunbeam-lit **Nectar Orchids** (`+1 HP` & jungle speed surge).
4. **Alpine Valley** *(Gale Strider • Sky Sovereign)*:
   - Sunlit summit sanctuary with alpine wildflower meadow & granite cliff GLSL terrain, towering granite wind-arches, windswept mountain pines, golden wind-braziers, and drifting cloud ribbons.
   - Nimble `biped` locomotion, electrified **Storm Spears** that arc 3D **Chain Lightning** across nearby foes (*Tempest Arc* evolution), **Zephyr Gust Barrier** orbiting cyclone rings + periodic **Cyclone Deflect Pulse** (destroys enemy projectiles & shoves swarming foes back) + **Cyclone Pulse** (*Cyclone Ward* evolution), crackling **Storm Totems** (lightning surge blasts), and trio **Resonant Wind Shrines** (chime 3 golden wind gates for `+1 HP` & a tailwind gale).
5. **Volcanic Eruption** *(Ashen Forgemaster • Obsidian Colossus)*:
   - Twilight ember-lit obsidian caldera with custom volcanic basalt & glowing magma-fissure GLSL terrain shader, obsidian archways, fractured basalt ramparts, jagged volcanic spires, molten crucible braziers, a bubbling SW **Magma Forge Vent**, towering erupting outer volcanoes, and rising glowing ash embers.
   - Grounded `biped` locomotion, explosive **Magma Orbs** with molten AoE splash that leave scorching **Lava Pools** dealing periodic burn damage (*Supernova Barrage* evolution), **Obsidian Bulwark** orbiting molten plates + pulsing **Scorching Cinder Aura** + lava-pooling **Caldera Nova** (*Inferno Crown* evolution), pressurized **Unstable Magma Geysers** (lava-pooling magma blasts), and homing **Phoenix Cinders** spawned every 8 kills and periodically from the Forge Vent (`+1 HP` & ember speed surge).
6. **Waterworld** *(Pirate Captain & Gilded Sloop • Abyssal Kraken Sovereign)*:
   - Seamless open animated GLSL ocean arena (`radius = 48` marked by a glowing golden nautical boundary ring) with Sea-Stack rock arches, tilted sunken shipwreck hulls, floating harbor buoy lanterns, distant tropical atolls, and a rotating-beam gilded lighthouse.
   - Playable **Pirate Ship & Masked Captain** (`ship` locomotion with rudder turning, banking heel, bow-lift, and foamy stern wake), **Twin Broadside Cannons + Swivel Bow-Chaser** with AoE splash damage, **Ironclad Hull Plating** hit-shield + wake-deployed **Whirlpool Sea Mines**, bobbing **Powder Kegs**, and drifting **Salvage Repair Barrels**.
7. **Full 6-Biome 3D Character & Bestiary Showcase:**
   - Accessible directly from the Start Screen and synchronized automatically to the currently selected realm. Features realm tabs for all 6 biomes (**48 bespoke 3D rigs** — 6 playable heroes including the **Pirate Captain & Gilded Sloop** plus all 42 biome-themed foes & Biome Lords), dynamic biome-tinted pedestal lighting & backgrounds, tuned framing for large ships & colossi, 360° orbit drag, and Active/Idle animation preview.
8. **Biome-Specific Procedural Web Audio (`src/game/audio.ts`):**
   - Synthesizes distinct zero-asset Web Audio cues tailored to each realm's kit: golden bow twangs (Desert), crystalline ice chimes (Tundra), airy spinning blade whirrs (Rainforest), crackling electric zings (Alpine), deep molten magma thumps (Volcanic), and punchy naval cannon booms (Waterworld), plus dedicated Frost Aegis shatter / Ironclad Hull clang blocks, ascending pentatonic Alpine Wind-Chime harmonies, and mythic Realm Portal open/enter chord swells.
9. **Wave 10 Biome Lord Lock & 3D Realm Portal Progression:**
   - Waves 1–9 escalate every 20 seconds (Wave 5 spawns a mid-stage Biome Lord that drops a double-upgrade Relic Chest).
   - Reaching Wave 10 locks progression and summons the scaled **Wave 10 Biome Lord** (`isRealmBoss`, `1.65×` HP). Defeating the Biome Lord marks the realm cleared and opens a dramatic 3D **Realm Transition Portal** with a directional HUD pointer.

## v11 Cel-Shaded Overhaul (`feat/v11-cel-shaded-overhaul`)
1. **Concept 2B Playable Hero (`src/entities/heroModels.ts` & `src/entities/celMaterial.ts`):**
   - Redesigned into an expressive cel-shaded **Nomadic Warrior-Archer** (*Hades* / *Prince of Persia* style) using 3-step `MeshToonMaterial` + crisp dark `BackSide` ink outlines, sunlit sculpted face, windswept dark hair, golden brow band, draped shawl, turquoise-gold sash, and biome-specific outfits & weapons across all 6 realms (including a tricorn-hatted **Corsair Pirate Captain** steering the cel-shaded **Gilded Sloop** in Waterworld).
2. **Zero Re-Skins — Distinct Creature Families Per Biome:**
   - **Tundra:** Frost Goblin, Snowy Owl Swooper, Glacial Frost-Centipede, Woolly Snow-Yeti, Tundra Woolly Mammoth, Floating Ice-Prism Elemental, Ancient Frost Giant Ymir.
   - **Rainforest:** Giant Poison Dart-Frog, Spotted Jungle Jaguar, Emerald Tree-Python, Giant Jungle Tarantula, Ancient Living Treant, Carnivorous Spore Pitcher-Plant, Quetzal Canopy Dragon.
   - **Alpine:** Winged Stone Gargoyle, Golden Mountain Eagle, Alpine Wind-Wisp Ribbon, Armored Mountain Ibex, Crag Stone Troll, Floating Storm-Bell Shrine, Royal Storm Griffin.
   - **Volcanic:** Cackling Fire Imp, Bouncing Lava-Slime, Magma Salamander, Obsidian Rhinoceros-Beetle, Molten Magma Golem, Floating Ember-Eye Beholder, Inferno Magma Dragon.
   - **Waterworld:** Corsair Boarding Skiff, Reef Hammerhead Shark, Electric Sea-Serpent, Colossal Armored Hermit-Crab, Rival Red-Sail Enemy Brigantine, Bioluminescent Storm-Jellyfish, Abyssal Kraken (8 writhing sucker tentacles).
3. **Organic GLSL Biome Arena Floors, Asymmetric Layouts & Dense Near-Perimeter Vistas (`src/game/terrainShader.ts`, `src/game/nearRimScenery.ts`):**
   - Replaced color-swapped tiled floors with `createArenaFloorMaterial(mode)` (wind-rippled golden sand, cracked blue frozen lake + snowbanks, mossy jungle loam + creeping roots + dappled sunlight, wildflower alpine meadow + gravel trail + granite, cracked basalt + pulsing magma fissures).
   - Replaced uniform 4-archway layouts with distinct asymmetric arena geometries per biome (including **3 Palm-Topped Sandy Mini-Atoll Islands** & zero land archways in Waterworld).
   - Packed characteristic landmarks right into the visible `r = 50–76` near-perimeter band across all 6 biomes (palm oases & Petra obelisks, Nordic pines & cliff watchtowers, layered jungle canopy & Mayan waterfalls, alpine chalets & snow-capped peaks, outer molten lava moat & obsidian bastions, rotating striped coastal lighthouse, pirate harbor fort & tropical islands).
4. **Fixed WebAudio Unlock + Layered SFX + Biome Ambience (`src/game/audio.ts`):**
   - Auto-unlocks `AudioContext` on any pointer/touch/key gesture and inside unmute, routes through a `DynamicsCompressorNode`, layers filtered noise bursts with crisp pitched sweeps, and adds a subtle toggleable procedural ambient soundscape for each biome.
5. **Prestige Reset + Realm Mastery Progression Balance:**
   - Advancing through a Realm Portal resets upgrades cleanly to Lv. 0 so every biome is a fresh build-crafting challenge while retaining **Cumulative Score**, **+1 permanent Max HP** per cleared realm (capped at `8`), and **+10% Realm Mastery** (+10% fire rate & +6% move speed per cleared realm). Enemy difficulty scales steeply across realms (**+45% HP**, **+8% speed**, tighter spawn pacing), with tightened Beacon (`1.65×`) and Fever (`1.22×`) multipliers.


## v12 Sprint 1 — Combat Feel (`feat/v12-combat-feel`)

Tuning for all of the following lives in `src/game/constants.ts` (section *Sprint 1: Combat Feel tuning*).

1. **Dash / Roll with i-frames (`src/game/input.ts`, `src/entities/player.ts`):**
   - **Space / Shift / J** on desktop, or the round **»** button at the bottom-right on touch screens.
   - 0.17 s burst at speed 31 (about 5 units), then you leave the dash at normal cruising speed. You're invulnerable for **0.3 s**, so enemy bodies and shots pass straight through. Dashing toward or away from a threat at the last moment is a real skill.
   - Base cooldown 2.1 s. Each **Move Speed** level cuts it by 7%, down to a floor of 1.15 s. The HUD button fills as it recharges and glows when ready. The dash leaves an afterimage trail in the biome's accent color and plays a synthesized whoosh.
2. **Damage that keeps up with enemies:**
   - New **Sunfire Might** upgrade (common, 5 levels): **+20% to all damage** (projectiles, splash, chain lightning, venom, shields, novas, shockwaves).
   - New **Keen Eye** upgrade (rare, 4 levels): **+9% crit chance** per level on top of a 5% base. Crits do **2× damage** and 1.5× knockback, and show a pink **CRIT!** pop-up.
   - **Realm Mastery** now also gives **+15% damage** per cleared realm. This covers the +45% enemy HP per realm, which projectiles stuck at 1 damage couldn't keep up with.
3. **Rarity that changes odds, plus Reroll and Banish (`src/game/engine.ts`, `src/ui/hud.ts`):**
   - Cards are drawn by weighted sampling without repeats. Relative weights are Common 1.0, Rare 0.62, Epic 0.34. Rare and Epic weights grow +2.5% per player level (capped at 2×).
   - Each realm grants **2 Rerolls** (button or **R**) and **1 Banish** (the ✕ on a card). A banished upgrade can't appear again for the rest of that realm, and the empty slot is refilled straight away. Charges reset with the Prestige Reset.
4. **Elite enemies (`src/entities/enemies.ts`):**
   - From **Wave 4**, normal spawns can roll an affix. The chance starts at 7%, adds 1.2% per wave and 2% per cleared realm, and is capped at 20%. Elites are 16% larger, have a pulsing ground ring and an HP bar in the affix color, and show a labelled pop-up when they spawn.
   - **Hasted:** ×1.45 speed, ×1.6 HP. **Armored:** ×2.6 HP, takes only 35% knockback. **Volatile:** ×1.8 HP; on death it leaves a **0.8 s fuse ring** and then explodes (radius 3.8), hurting the player *and* nearby enemies. **Splitting:** ×1.7 HP; on death it splits into two smaller, weaker copies.
   - Rewards: ×2.5 score and XP, plus a burst of 3 gold shards and an **ELITE SLAIN!** pop-up.

## v13 Sprint 2 — Living Arenas (`feat/v13-living-arenas`)

All Sprint 2 logic lives in `src/entities/arenaEvents.ts` (`ArenaEventManager`) with tuning in `src/game/constants.ts`.

1. **Per-Biome Dynamic Wave Events (Wave 3+, recurring every 13.5–19s with 2.2s telegraph):**
   - **Desert — Sandstorm:** Directional wind gust pushes both player and enemies while sweeping sand streaks fill the air and fog tightens (`0.64×`). Taking shelter in the NW Oasis cuts wind push to `25%`.
   - **Tundra — Black Ice Squall:** 5 telegraphed glossy ice patches freeze across the basin alongside a chilly crosswind. Moving across Black Ice drastically reduces friction (`0.2×`) and boosts slide speed (`+18%`); standing in the Thermal Spring cancels the slip.
   - **Rainforest — Vine Snare Bloom:** 6 telegraphed thorn coils erupt across the clearing, slowing (`0.42×`) and poisoning enemies (`applyVenom`) while slowing the player (`0.54×`) unless you dash through them.
   - **Alpine — Avalanche Lanes:** 2–3 wide telegraphed snow lanes sweep across the pass with tumbling boulders, dealing `1 HP` to the player (dashable) and `3` scaled damage + heavy knockback (`14`) to enemies.
   - **Volcanic — Meteor Shower:** Staggered crimson target rings track the arena as burning meteors crash down, dealing AoE damage (`1 HP` player, `3.5` enemies) and leaving short-lived `3.6s` burning lava pools.
   - **Waterworld — Roaming Maelstroms:** 3 drifting whirlpools pull ships and sea foes toward their vortex centers (dash breaks free) and damage anything caught inside the eye.
2. **Tactical Biome Hazard Zones (upgraded from flat 8–14% slows):**
   - **Desert Oasis:** Heavily slows enemies (`0.65×`), shelters from Sandstorms, and grants `+15%` fire rate.
   - **Tundra Thermal Spring:** Scalds enemies (`1 dmg / 0.9s`) and grants Black Ice immunity in addition to healing charge.
   - **Rainforest Mire:** Bogs down (`0.62×`) and poisons enemies (`applyVenom`) lured through the pool.
   - **Alpine Stormwell:** Grants `+22%` speed and `1.4×` dash recharge while shocking enemies (`1 dmg / 1.1s` + knockback).
   - **Volcanic Forge Vent:** Scorches enemies (`1.2 dmg / 0.7s`) and grants **Forge Overcharge (`+35%` damage)**, but staying inside continuously for `1.85s` triggers a heat burn (`1 HP`), creating an intentional dash-in / dash-out rhythm.
   - **Waterworld Coral Shoals:** Scrapes and slows enemies (`0.58×`, `1 dmg / 1.2s`) while boosting player ship reload speed by `+20%`.
3. **Waves 8–10 Arena Shrink:**
   - Starting at Wave 8, a biome-themed outer hazard wall smoothly shrinks the safe radius from `48` → `41.5` (W8) → `36.5` (W9) → `32.5` (W10), escalating pressure for the Wave 10 Biome Lord fight.
   - Beacons automatically spawn inside the current safe radius, lingering outside triggers an urgent HUD warning + periodic `1 HP` damage every `1.4s`, and defeating the Wave 10 Boss recedes the boundary cleanly when the Realm Portal opens.

## v14 Sprint 3 — Build Depth (`feat/v14-build-depth`)

Catalogs and carryover logic live in `src/game/relics.ts`, wired across `src/entities/player.ts`, `src/entities/projectiles.ts`, `src/entities/beacon.ts`, `src/game/engine.ts`, and `src/ui/hud.ts`.

1. **B3 — Cross-Realm Build Carryover (replaces full Prestige Wipe):**
   - Stepping through the Wave 10 Realm Portal now **carries over your top 3 highest-leveled universal upgrades** (capped at Lv.2 each) plus **all collected Passive Relics**, alongside `+1` permanent Max HP and Realm Mastery (`+10%` fire rate, `+6%` speed, `+15%` damage per cleared realm).
   - The Realm Cleared screen previews the exact top-3 upgrades and Relics carrying forward.
2. **B4 — 12 Biome-Exclusive Signature Upgrades + 6 Apex Evolutions (2 per biome, max Lv.3):**
   - **Desert:** *Mirage Afterimage* (dash launch solar blast) & *Solar Flare* (crits detonate AoE solar splash) → **Sun-King Ascension**.
   - **Tundra:** *Glacial Shatter* (chilled kills burst into piercing frost splinters) & *Permafrost Execution* (`+25%/lv` damage to chilled foes) → **Absolute Zero**.
   - **Rainforest:** *Spore Contagion* (venomed kills burst & spread venom) & *Razor Canopy* (`+1/lv` extra chakram ricochet) → **Blight Monarch**.
   - **Alpine:** *Storm Conduit* (`+1/lv` chain jump & `+35%/lv` arc damage) & *Tailwind Surge* (dash cyclone knocks back enemies & erases shots) → **Tempest Sovereign**.
   - **Volcanic:** *Blazing Stride* (dash lays burning lava pools along your path) & *Pyroclastic Core* (`30% + 15%/lv` fiery detonation on kill) → **Caldera Titan**.
   - **Waterworld:** *Grapeshot Salvo* (`+1/lv` cannonball & `+20%/lv` splash radius) & *Riptide Wake* (dash drops a live Whirlpool Mine, `+25%/lv` mine damage) → **Leviathan Dreadnought**.
   - Reaching Lv.2 in both of a biome's signature upgrades unlocks that realm's **Apex Evolution** (`+15%` all damage + `+25%` signature power).
3. **B5 — 10 Run-Wide Passive Relics (kept across all 6 realms):**
   - Drafted (pick 1 of 3 unowned) from **Wave 5 Relic Chests** and **every 3rd Elite kill** (plus 1 bonus upgrade pick right after):
   - *Cinder Greaves*, *Glass Sunstone*, *Twin Quiver*, *Vampiric Scarab*, *Chrono Compass*, *Beacon Heart*, *Executioner's Seal*, *Storm Magnet*, *Aegis Crest*, and *Volatile Sigil*.

## v15 Playtest Polish (`feat/v15-playtest-polish`)

1. **Return to Main Menu:** Added a **Return to Main Menu** button to the Pause, Game Over, and Victory screens (`index.html`, `src/ui/hud.ts`, `src/game/engine.ts`) that saves high score, cleanly resets entities, and returns to the start screen with a freshly rolled biome backdrop.
2. **Randomized Starting Biome & Shuffled 6-Realm Progression (`src/game/biomes/index.ts`, `src/game/engine.ts`, `src/ui/hud.ts`):**
   - Defaults to **Random Realm Rotation** (`createShuffledBiomeOrder`), booting onto a random realm and shuffling all 6 realms each run (avoiding back-to-back identical starts on restarts).
   - Optionally clicking any specific biome card on the start screen begins in that realm while still randomly shuffling the remaining 5 realms. Both the Wave 10 Portal and Realm Cleared preview track the shuffled sequence.
3. **High-Contrast Luminous XP Crystals & Auto-Merging Mega Shards (`src/entities/pickups.ts`):**
   - Enlarged XP crystals (`0.42` elongated diamonds) in bloom-ready neon magenta-violet (`emissiveIntensity: 1.38`) and hot solar gold (`1.55`) — standing out cleanly against all 6 biome floor palettes — paired with additive glow sprites and pulsing ground halo rings.
   - Clusters of 3+ nearby uncollected shards automatically consolidate into larger, brighter **Mega Shards** (summing exact XP/score, with an orbiting golden ring and `MEGA XP +XX!` callout on pickup).
4. **Relic Chest & Elite Pacing Balance:**
   - Tightened Elite spawn rates (`5%` base + `0.8%`/wave + `1.5%`/realm, cap `14%`) and capped Elite bonus Relic Chests to **at most 1 per realm** (after `8` Elite kills in that realm), alongside the guaranteed Wave 5 Mini-Boss chest (max **2 Relic Chests per realm**, pacing our 10-Relic pool cleanly across a full 6-realm run).
   - Opening a Relic Chest grants **1 clean Passive Relic draft** without forcing a back-to-back upgrade modal (falling back to 1 bonus upgrade if all 10 Relics are already owned).

## v16 Sprint 4 — Boss Identity, Endless Ascension & Sunstone Shrine (`feat/v16-boss-identity-endless`)

1. **Dedicated Biome Lord Boss Health Bar & 6 Signature Attack Patterns (`src/entities/enemies.ts`, `src/ui/hud.ts`, `src/game/engine.ts`):**
   - Top-center Boss HUD bar (`#boss-hud`) displays the active Wave 5 Mini-Boss or Wave 10 Realm Lord name, phase label, signature move tag, live HP readout, and a **50% Phase II notch** that shifts to crimson-gold when enraged.
   - Each Biome Lord executes a distinct signature attack with Phase II escalation (`<= 50% HP`, `22%` faster cooldowns + enlarged volleys + flanking squad summon):
     - **Desert (Pharaoh Warlord):** *Solar Ring Axe-Slam* — radial slam + 8-way (Phase II: 12-way) sun-bolt ring.
     - **Tundra (Ancient Frost Giant Ymir):** *Glacial Frost Fan* — radial stomp + aimed 5-shard (Phase II: 7-shard) frost fan.
     - **Rainforest (Quetzal Canopy Dragon):** *Venom Spiral Barrage* — dual-speed 10-bolt (Phase II: 14-bolt) toxic spiral volley.
     - **Alpine (Royal Storm Griffin):** *Diving Cyclone Charge* — telegraphed high-speed aerial dive lane ending in a 4-way (Phase II: 8-way) lightning star burst.
     - **Volcanic (Inferno Magma Dragon):** *Caldera Magma Eruption* — oversized radial blast + 6-way (Phase II: 10-way) magma barrage.
     - **Waterworld (Abyssal Kraken):** *Abyssal Vortex & Ink Sweep* — draws the player inward during telegraph windup (dash breaks free) before unleashing a rotating 8-way (Phase II: 12-way) ink burst.
2. **Endless Ascension Loop (`src/game/engine.ts`, `src/ui/hud.ts`, `index.html`):**
   - Conquering all 6 realms unlocks **Enter Endless Ascension** on the Grand Victory screen, launching Ascension Cycle 2+ with a freshly shuffled 6-realm sequence, full build/Relic carryover, escalating enemy HP (`+35%`/cycle) & speed (`+6%`/cycle), `+50%` score bonus per cycle, and `ASC N` HUD tags.
3. **Sunstone Shrine Meta-Progression & Career Records (`src/game/meta.ts`, `src/ui/hud.ts`):**
   - Persists lifetime career telemetry (`localStorage`: total runs, foes slain, bosses felled, realms cleared, max Ascension, best combo, and **Sunstone Essence** earned each run).
   - **4 Permanent 3-Rank Shrine Blessings** purchasable from the Start Screen's **Sunstone Shrine** modal: *Merchant's Dice* (`+1` reroll/realm), *Solar Edge* (`+4%` base crit), *Sands of Swiftness* (`+4%` speed & dash recharge), and *Sunstone Fortune* (`+10%` XP & score gain).
4. **End-of-Run Telemetry Summary (`src/ui/hud.ts`, `index.html`):**
   - Game Over and Grand Victory screens display Foes Slain, Bosses Felled, Peak Combo, Earned Sunstone Essence, and your collected Passive Relics.


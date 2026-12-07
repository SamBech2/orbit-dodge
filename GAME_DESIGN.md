# Sunstone Arena — Game Design Document

## 1. Overview
- **Title:** Sunstone Arena
- **Genre:** Top-down 3D Golden Hour Fantasy / Medieval / Desert survival arena
- **Target Stack:** Vite + TypeScript (vanilla-ts) + Three.js (`GLTFLoader` + `DRACOLoader` + `SkeletonUtils`, custom GLSL desert terrain shader, sculpted procedural beasts)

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

## 3. Hybrid Rigged Characters (CC0 KayKit `.glb` + Sculpted Beasts)
- **Playable Hero — Dune Ranger (`desert-warrior.glb`, CC0 KayKit Rogue + custom desert bone props):**
  - Rigged humanoid with uncovered sculpted face, gilded recurve **Sun-Bow** attached to `handslot.l`, and a 6-segment *Journey*-style flowing crimson-and-gold scarf anchored to `chest`.
  - **Fluid Movement & Aim-While-Running:** Snappy acceleration/deceleration momentum, smooth shortest-angle leg turning with subtle turn banking, and independent upper-body torso twisting (`spine` + `chest`) toward the locked enemy while striding.
- **7 Desert Fantasy Enemies (4 Rigged KayKit `.glb` Humanoids + 3 Sculpted Beasts):**
  1. **Sand-Wraith Raider** *(Chaser, `raider.glb`)* — Skeletal desert raider with curved bronze scimitar.
  2. **Dune Jackal** *(Pack Flanker, packs of 2–3)* — Contoured quadruped desert hound with articulated paws & bushy curved tail.
  3. **Sand-Viper** *(Ambush Serpent)* — Diamond-scaled emerald cobra with sculpted hood, twin fangs & S-curve slither.
  4. **Giant Desert Scorpion** *(Armored Lunger + HP bar)* — Paints a crimson lunge telegraph stripe before rocketing forward.
  5. **Brass Juggernaut** *(Shielded Brute + HP bar, `juggernaut.glb`)* — Tower Shield & Morningstar brute with a telegraphed golden **Shield-Bash Charge**.
  6. **Sun-Cult Acolyte** *(Ranged Sorcerer, `acolyte.glb`)* — Skeletal sorcerer with solar staff, orbiting wisp & telegraphed arcane bolts.
  7. **Pharaoh Warlord** *(Mini-Boss every 5 waves + HP bar, `warlord.glb`)* — Crowned Barbarian sovereign with twin Crescent Greataxes, orbiting runic rings, periodic telegraphed **Radial Axe-Slam Shockwave**, 50% HP **Dune Jackal pack summon**, and **Pharaoh Relic Chest** drop.
- **Smart Obstacle-Avoidance Steering:** All enemies compute tangential avoidance vectors around temple walls, arch pillars, braziers, and oasis palms so they flow smoothly around cover without snagging.
- **3D Character Showcase:** Inspect the Dune Ranger and all 7 enemies up close from the Start screen on a Golden Hour pedestal with 360° drag and Active/Idle toggle.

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

# Sunstone Arena — Game Design Document

## 1. Overview
- **Title:** Sunstone Arena
- **Genre:** Top-down 3D Fantasy / Medieval / Desert survival arena
- **Target Stack:** Vite + TypeScript (vanilla-ts) + Three.js (`GLTFLoader` + `DRACOLoader` + procedural articulated rigs + offscreen Canvas procedural textures)

## 2. Visual Direction & Expanded Desert Arena
Warm, sun-drenched desert ruins blending a clean pastel palette with tactile procedural sandstone flagstones, wind-rippled dunes, and weathered stone bump/roughness variation:

- **Expanded Playable Arena (`radius = 34`):**
  - **Sunken Central Sun-Dial Plaza:** Golden inlaid compass medallion surrounded by flickering bronze torch braziers.
  - **4 Broken Sandstone Archways:** Overhead cracked stone lintels with twin cover columns that block projectiles and frame clear running lanes.
  - **4 Crumbling Low Temple Walls:** Oriented stone ruins with rubble creating rich tactical kiting routes and cover against ranged sorcerers.
  - **Shallow Oasis Sanctuary:** Shimmering turquoise-mint oasis pool framed by swaying desert date palms (gently slows wading for both player and enemies).
  - **8 Rim Spawn Gates:** Pulsing crystal gates around the arena perimeter combined with telegraphed mid-arena ambush rings (never spawning inside the safe radius around the player).
- **Surrounding Desert Vista:** Sculpted rolling desert dunes, weathered obelisks, floating golden dust motes, and a distant desert citadel silhouette fading into warm golden horizon haze.

## 3. Characters & `.glb` Hero Pipeline
- **Playable Hero — Dune Ranger:**
  - Hooded desert archer in coral-crimson shawl, cream tunic, leather quiver, and recurve **Sun-Bow** firing glowing golden **Sun-Arrows**.
  - Wired with `GLTFLoader` + `DRACOLoader`: dropping a custom model at `public/assets/models/desert-warrior.glb` automatically replaces the procedural hero and hooks up `Idle`, `Run`, and `Attack` animation clips.
- **7 Fantasy / Medieval / Desert Enemy Archetypes:**
  1. **Sand-Wraith Raider** *(Chaser)* — Hooded desert bandit with curved bronze dagger.
  2. **Dune Jackal** *(Pack Flanker)* — Fast desert hounds hunting in coordinated packs of 2–3.
  3. **Sand-Viper** *(Ambush Serpent)* — Multi-segment desert serpent erupting from ambush rings and weaving in S-curves.
  4. **Giant Desert Scorpion** *(Armored Lunger)* — Chitin-armored arachnid with snapping pincers, stinger tail, and short-range lunges.
  5. **Brass Juggernaut** *(Shielded Brute)* — Hulking bronze desert knight with tower shield, heavy mace, and high knockback resistance.
  6. **Sun-Cult Acolyte** *(Ranged Sorcerer)* — Floating robed desert mage with horned solar headdress, telegraphed aim laser, and arcane bolts.
  7. **Pharaoh Warlord** *(Mini-Boss, every 5 waves)* — Towering crowned sovereign with twin greataxes and floating runic rings.
- **3D Character Showcase:** Accessible from the Start screen to spin and inspect the Dune Ranger and all 7 enemies up close on a rotating sandstone pedestal.

## 4. Controls & Combat Loop
- **Mobile:** Floating one-thumb virtual joystick anywhere on screen (works in portrait and landscape).
- **Desktop:** `WASD` / `Arrow` keys, `P`/`Esc` to pause, `M` to mute, `1`/`2`/`3` for upgrade selection.
- **Auto-Aim & Fire:** Automatically locks onto the nearest enemy in range (with subtle firing-range ring and target reticle).
- **Upgrades (8 total with rarity tiers & caps):** Faster Fire Rate, Faster Move Speed, Shard Magnet, Sunstone Vitality, Multi-Shot, Piercing Arrows, Orbiting Shield, and Sunstone Nova.
- **Sunstone Beacon Twist:** Spawns every 15s for 9s with a light beam, floating crystal, and off-screen directional pointer. Standing inside doubles fire rate & score and charges a **healing shockwave** at 100%.

## 5. Mobile Browser Optimizations
- Renderer pixel ratio capped at `Math.min(window.devicePixelRatio, 2)`.
- Player-centered directional shadow frustum for crisp shadows across the 68-unit-wide arena.
- Clean resize/orientation handling, `touch-action: none`, `0.35s` upgrade modal anti-misclick lock, procedural Web Audio SFX with mute persistence, and automatic pause on tab hide (`visibilitychange`).

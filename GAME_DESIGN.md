# Sunstone Arena — Game Design Document

## 1. Overview
- **Title:** Sunstone Arena
- **Genre:** Top-down 3D Golden Hour Fantasy / Medieval / Desert survival arena
- **Target Stack:** Vite + TypeScript (vanilla-ts) + Three.js (`GLTFLoader` + `DRACOLoader`, sculpted `LatheGeometry` / `TubeGeometry` / `ExtrudeGeometry` character rigs, procedural canvas material & detail textures)

## 2. Visual Direction & Grand Desert Valley (`radius = 48`)
Golden Hour Desert Fantasy (*Journey* / *Monument Valley* mood) with a painted sunset sky dome, giant low glowing desert sun, twilight-indigo rim contrast, and warm golden atmospheric depth:

- **Grand Playable Arena (`radius = 48`, 100% solid watertight colliders):**
  - **Sunken Central Sun-Dial Plaza:** Golden inlaid compass medallion ringed by flickering bronze torch braziers.
  - **4 Grand Broken Sandstone Archways:** Tall cracked overhead lintels with fluttering crimson-and-gold tapestries and watertight plinth colliders.
  - **6 Crumbling Low Temple Walls:** Carved golden sun-hieroglyph relief bands with rubble strictly bounded inside solid oriented wall colliders.
  - **Oasis Sanctuary:** Shimmering turquoise pool with shoreline foam, river stones, reeds, glowing golden sun-lotus blooms, and 3 swaying date palms with solid trunk colliders.
  - **8 Grand Rim Portal Archways:** Sandstone portal shrines with carved obelisk pillars, twin mini-braziers, swirling glowing arcane vortex discs, and surging runic ground pads.
- **Exterior Desert Canyon Valley & Horizon:**
  - Stepped sandstone canyon / plateau cliff walls & weathered multi-arch desert aqueducts framing the outer dunes.
  - Perimeter foothill oasis palms, dry desert scrub bushes, and sandstone boulders along the arena cliff base.
  - Layered mountain mesas, towering golden-capped pyramids flanking the northern Desert Citadel, and desert hawks circling high overhead.

## 3. Sculpted Characters & `.glb` Hero Pipeline
All characters use smooth sculpted anatomy (`LatheGeometry`, `TubeGeometry`, `ExtrudeGeometry`) and painted procedural canvas detail textures (gold embroidery, riveted bronze, chitin stripes, cobra scales, pharaoh nemes stripes):

- **Playable Hero — Dune Ranger:**
  - Open-front sculpted desert hood & wrapped turban/keffiyeh framing a clearly visible face (warm sunlit skin, sculpted brow & nose bridge, expressive eyes, lower desert face-cloth).
  - Athletic layered tunic, bronze shoulder pauldron, arrow quiver, curved `TubeGeometry` recurve **Sun-Bow** firing luminous golden **Sun-Arrows**, sunlit running dust puffs, and a 6-segment *Journey*-style flowing crimson-and-gold scarf.
  - Wired with `GLTFLoader` + `DRACOLoader` for optional custom `.glb` drop-in at `public/assets/models/desert-warrior.glb`.
- **7 Desert Fantasy Enemies + Heavy HP Bars:**
  1. **Sand-Wraith Raider** *(Chaser)* — Flared desert cloak & curved bronze scimitar.
  2. **Dune Jackal** *(Pack Flanker, packs of 2–3)* — Contoured quadruped desert hound with articulated paws & bushy curved tail.
  3. **Sand-Viper** *(Ambush Serpent)* — Diamond-scaled emerald cobra with sculpted hood, twin fangs & S-curve slither.
  4. **Giant Desert Scorpion** *(Armored Lunger + HP bar)* — Striped chitin carapace, 6 curved legs, snapping pincers & arching glowing venom stinger.
  5. **Brass Juggernaut** *(Shielded Brute + HP bar)* — Riveted bronze desert knight with crested helm, curved engraved Tower Shield & spiked morningstar.
  6. **Sun-Cult Acolyte** *(Ranged Sorcerer)* — Flaring sapphire-gold robe, swept crescent horns & curved crook-staff with glowing arcane wisp.
  7. **Pharaoh Warlord** *(Mini-Boss every 5 waves + HP bar)* — Striped Nemes sovereign with twin crescent greataxes & orbiting golden runic rings.
- **3D Character Showcase:** Inspect the Dune Ranger and all 7 enemies up close from the Start screen on a Golden Hour pedestal with 360° drag and Active/Idle toggle.

## 4. Dramatic Spawn Zones & Controls
- **Rim Portal Archways** flare with swirling arcane vortices and trigger a subtle off-screen directional warning pulse when surging outside the camera view.
- **Mid-Arena Ambush Zones** erupt with rotating geometric runic summoning circles, rising vertical light beams, and sand-cloud bursts.
- **Boss Summoning Ritual:** Massive crimson-gold light pillar & dual counter-rotating rune seals before the **Pharaoh Warlord** steps forth every 5 waves.
- **Controls:** One-thumb floating virtual joystick (mobile) + `WASD`/Arrows (desktop), auto-aim & auto-fire, 8 upgrades with rarity tiers & caps, chargeable **Sunstone Beacon** with healing shockwave, Pause/Mute HUD controls, and Warm Golden Hour Fantasy UI.

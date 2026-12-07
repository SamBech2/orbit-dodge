import { DESERT_BIOME } from './biomes/desert';
import type { BiomeArenaLayout } from './biomes/types';

export interface Pos2D {
  x: number;
  z: number;
}

let activeLayout: BiomeArenaLayout = DESERT_BIOME.layout;

/**
 * Sets the active biome's arena layout used by static collisions, hazard zones,
 * and enemy obstacle-avoidance steering.
 */
export function setActiveArenaLayout(layout: BiomeArenaLayout): void {
  activeLayout = layout;
}

/**
 * Returns the currently active biome's arena layout.
 */
export function getActiveArenaLayout(): BiomeArenaLayout {
  return activeLayout;
}

/**
 * Pushes a circle entity cleanly out of all circular pillars and oriented
 * rectangular walls in the active biome arena.
 */
export function resolveArenaStaticCollisions(
  pos: Pos2D,
  entityRadius: number,
): void {
  for (let pass = 0; pass < 2; pass++) {
    resolveStaticPass(pos, entityRadius);
  }
}

function resolveStaticPass(pos: Pos2D, entityRadius: number): void {
  // 1. Circular columns, archway posts, props, braziers & portal pillars
  for (const obs of activeLayout.obstacles) {
    const dx = pos.x - obs.x;
    const dz = pos.z - obs.z;
    const minDist = entityRadius + obs.radius;
    const distSq = dx * dx + dz * dz;
    if (distSq < minDist * minDist) {
      const dist = Math.sqrt(distSq) || 0.001;
      pos.x = obs.x + (dx / dist) * minDist;
      pos.z = obs.z + (dz / dist) * minDist;
    }
  }

  // 2. Oriented rectangular walls (ruins, glacier ridges, shipwrecks)
  for (const wall of activeLayout.walls) {
    const cos = Math.cos(wall.rotationY);
    const sin = Math.sin(wall.rotationY);
    const relX = pos.x - wall.x;
    const relZ = pos.z - wall.z;

    // Transform into wall-local space (inverse of Three.js Y-rotation)
    const localX = relX * cos - relZ * sin;
    const localZ = relX * sin + relZ * cos;

    const clampedX = Math.max(-wall.halfWidth, Math.min(wall.halfWidth, localX));
    const clampedZ = Math.max(-wall.halfDepth, Math.min(wall.halfDepth, localZ));

    const diffX = localX - clampedX;
    const diffZ = localZ - clampedZ;
    const distSq = diffX * diffX + diffZ * diffZ;

    if (distSq < entityRadius * entityRadius) {
      let pushLocalX = 0;
      let pushLocalZ = 0;

      if (distSq > 0.00001) {
        const dist = Math.sqrt(distSq);
        const overlap = entityRadius - dist;
        pushLocalX = (diffX / dist) * overlap;
        pushLocalZ = (diffZ / dist) * overlap;
      } else {
        // Center is inside wall: push along shallowest axis
        const penX = wall.halfWidth - Math.abs(localX);
        const penZ = wall.halfDepth - Math.abs(localZ);
        if (penX < penZ) {
          pushLocalX = (localX >= 0 ? 1 : -1) * (penX + entityRadius);
        } else {
          pushLocalZ = (localZ >= 0 ? 1 : -1) * (penZ + entityRadius);
        }
      }

      // Rotate push vector back to world space (Three.js Y-rotation)
      pos.x += pushLocalX * cos + pushLocalZ * sin;
      pos.z += -pushLocalX * sin + pushLocalZ * cos;
    }
  }
}

/**
 * Returns true if a circle (projectile, spawn point, or beacon) overlaps any
 * pillar or wall in the active biome layout.
 */
export function intersectsArenaStatics(
  x: number,
  z: number,
  radius: number,
): boolean {
  for (const obs of activeLayout.obstacles) {
    const dx = x - obs.x;
    const dz = z - obs.z;
    const r = obs.radius + radius;
    if (dx * dx + dz * dz <= r * r) {
      return true;
    }
  }

  for (const wall of activeLayout.walls) {
    const cos = Math.cos(wall.rotationY);
    const sin = Math.sin(wall.rotationY);
    const relX = x - wall.x;
    const relZ = z - wall.z;
    const localX = relX * cos - relZ * sin;
    const localZ = relX * sin + relZ * cos;

    const clampedX = Math.max(-wall.halfWidth, Math.min(wall.halfWidth, localX));
    const clampedZ = Math.max(-wall.halfDepth, Math.min(wall.halfDepth, localZ));
    const dx = localX - clampedX;
    const dz = localZ - clampedZ;
    if (dx * dx + dz * dz <= radius * radius) {
      return true;
    }
  }

  return false;
}

/**
 * Returns true if the world point lies inside the active biome's hazard /
 * sanctuary zone (oasis pool, thermal hot-spring, coral reef, etc.).
 */
export function isInsideHazardZone(x: number, z: number): boolean {
  const zone = activeLayout.hazardZone;
  const dx = x - zone.x;
  const dz = z - zone.z;
  const r = zone.radius - 0.35;
  return dx * dx + dz * dz <= r * r;
}

/**
 * Returns a movement speed multiplier when moving through the active biome's
 * hazard or sanctuary zone.
 */
export function getHazardZoneSpeedMultiplier(x: number, z: number): number {
  return isInsideHazardZone(x, z) ? activeLayout.hazardZone.slowMultiplier : 1;
}

/**
 * Returns a movement speed multiplier when wading through the active biome's
 * hazard / oasis pool (backwards-compatible alias for getHazardZoneSpeedMultiplier).
 */
export function getOasisSpeedMultiplier(x: number, z: number): number {
  return getHazardZoneSpeedMultiplier(x, z);
}

/**
 * Computes a smooth tangential steering vector so enemies naturally flow around
 * circular pillars, props, and oriented walls instead of snagging.
 */
export function computeObstacleAvoidanceSteer(
  x: number,
  z: number,
  dirX: number,
  dirZ: number,
  entityRadius: number,
): Pos2D {
  let steerX = 0;
  let steerZ = 0;
  const lookAhead = entityRadius + 2.35;

  // 1. Deflect around circular pillars, braziers & props
  for (const obs of activeLayout.obstacles) {
    const toObsX = obs.x - x;
    const toObsZ = obs.z - z;
    const maxCheck = obs.radius + lookAhead;
    const distSq = toObsX * toObsX + toObsZ * toObsZ;
    if (distSq >= maxCheck * maxCheck || distSq < 0.0001) continue;

    // Only steer if obstacle is ahead of our movement vector
    const forwardDot = toObsX * dirX + toObsZ * dirZ;
    if (forwardDot <= -obs.radius * 0.2) continue;

    const dist = Math.sqrt(distSq);
    const clearance = obs.radius + entityRadius + 0.55;
    const perpDist = Math.abs(-toObsX * dirZ + toObsZ * dirX);
    if (perpDist > clearance + 0.65) continue;

    const weight = Math.max(0, 1 - dist / maxCheck);
    // Choose tangent side that curves away from the obstacle center
    const cross = dirX * toObsZ - dirZ * toObsX;
    const side = cross >= 0 ? -1 : 1;
    const tangX = -dirZ * side;
    const tangZ = dirX * side;
    const awayX = -toObsX / dist;
    const awayZ = -toObsZ / dist;

    steerX += (tangX * 1.15 + awayX * 0.55) * weight * 1.45;
    steerZ += (tangZ * 1.15 + awayZ * 0.55) * weight * 1.45;
  }

  // 2. Deflect smoothly along oriented walls
  for (const wall of activeLayout.walls) {
    const cos = Math.cos(wall.rotationY);
    const sin = Math.sin(wall.rotationY);
    const relX = x - wall.x;
    const relZ = z - wall.z;

    const localX = relX * cos - relZ * sin;
    const localZ = relX * sin + relZ * cos;

    const clampedX = Math.max(-wall.halfWidth, Math.min(wall.halfWidth, localX));
    const clampedZ = Math.max(-wall.halfDepth, Math.min(wall.halfDepth, localZ));
    const diffX = localX - clampedX;
    const diffZ = localZ - clampedZ;
    const distSq = diffX * diffX + diffZ * diffZ;
    const avoidRange = entityRadius + 2.15;

    if (distSq >= avoidRange * avoidRange) continue;

    const dist = Math.sqrt(distSq) || 0.001;
    const normLocalX = diffX / dist;
    const normLocalZ = diffZ / dist;

    // Transform desired direction into wall-local space (inverse of Three.js Y-rotation)
    const dirLocalX = dirX * cos - dirZ * sin;
    const dirLocalZ = dirX * sin + dirZ * cos;

    // Only steer if moving toward the wall surface
    const approach = -(dirLocalX * normLocalX + dirLocalZ * normLocalZ);
    if (approach <= -0.15) continue;

    const weight = Math.max(0, 1 - dist / avoidRange);
    // Slide along the wall's long axis toward the closer end (or in desired dir)
    let slideSign = dirLocalX >= 0 ? 1 : -1;
    if (Math.abs(dirLocalX) < 0.25) {
      slideSign = localX >= 0 ? 1 : -1;
    }

    const steerLocalX = slideSign * 1.35 + normLocalX * 0.65;
    const steerLocalZ = normLocalZ * 0.85;

    // Rotate steer vector back to world space (Three.js Y-rotation)
    steerX += (steerLocalX * cos + steerLocalZ * sin) * weight * 1.65;
    steerZ += (-steerLocalX * sin + steerLocalZ * cos) * weight * 1.65;
  }

  return { x: steerX, z: steerZ };
}

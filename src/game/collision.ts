import { ARENA_OBSTACLES, ARENA_WALLS, OASIS_POOL } from './constants';

export interface Pos2D {
  x: number;
  z: number;
}

/**
 * Pushes a circle entity cleanly out of all circular pillars and oriented
 * rectangular temple walls in the arena.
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
  // 1. Circular columns & archway posts
  for (const obs of ARENA_OBSTACLES) {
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

  // 2. Oriented rectangular crumbling temple walls
  for (const wall of ARENA_WALLS) {
    const cos = Math.cos(-wall.rotationY);
    const sin = Math.sin(-wall.rotationY);
    const relX = pos.x - wall.x;
    const relZ = pos.z - wall.z;

    // Transform into wall-local space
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

      // Rotate push vector back to world space
      const invCos = Math.cos(wall.rotationY);
      const invSin = Math.sin(wall.rotationY);
      pos.x += pushLocalX * invCos - pushLocalZ * invSin;
      pos.z += pushLocalX * invSin + pushLocalZ * invCos;
    }
  }
}

/**
 * Returns true if a circle (projectile, spawn point, or beacon) overlaps any
 * pillar or crumbling temple wall.
 */
export function intersectsArenaStatics(
  x: number,
  z: number,
  radius: number,
): boolean {
  for (const obs of ARENA_OBSTACLES) {
    const dx = x - obs.x;
    const dz = z - obs.z;
    const r = obs.radius + radius;
    if (dx * dx + dz * dz <= r * r) {
      return true;
    }
  }

  for (const wall of ARENA_WALLS) {
    const cos = Math.cos(-wall.rotationY);
    const sin = Math.sin(-wall.rotationY);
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
 * Returns a movement speed multiplier when wading through the shallow oasis pool.
 */
export function getOasisSpeedMultiplier(x: number, z: number): number {
  const dx = x - OASIS_POOL.x;
  const dz = z - OASIS_POOL.z;
  const r = OASIS_POOL.radius - 0.35;
  return dx * dx + dz * dz <= r * r ? OASIS_POOL.slowMultiplier : 1;
}

/**
 * Computes a smooth tangential steering vector so enemies naturally flow around
 * circular pillars, palms, and oriented crumbling temple walls instead of snagging.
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

  // 1. Deflect around circular pillars, braziers & palm trunks
  for (const obs of ARENA_OBSTACLES) {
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

  // 2. Deflect smoothly along oriented crumbling temple walls
  for (const wall of ARENA_WALLS) {
    const cos = Math.cos(-wall.rotationY);
    const sin = Math.sin(-wall.rotationY);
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

    // Transform desired direction into wall-local space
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

    const invCos = Math.cos(wall.rotationY);
    const invSin = Math.sin(wall.rotationY);
    steerX += (steerLocalX * invCos - steerLocalZ * invSin) * weight * 1.65;
    steerZ += (steerLocalX * invSin + steerLocalZ * invCos) * weight * 1.65;
  }

  return { x: steerX, z: steerZ };
}

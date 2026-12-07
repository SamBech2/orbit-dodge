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

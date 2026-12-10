import type { ArenaConfig, Coord } from "./protocol.js";

// Calculate ratio currentVelocity / velocity at defaultRadius
export const radiusFactor = (
  radius: number,
  defaultRadius: number = 25,
): number => {
  return Math.pow(radius / defaultRadius, -0.45);
};

/**
 * One step of cell movement toward `target`.
 * Speed = (dist / rampDistance capped at 1)^2 * baseSpeed * radiusFactor(radius)
 * (units/s), capped at the remaining distance to the target.
 */
export const moveCell = (
  pos: Coord,
  radius: number,
  target: Coord,
  baseSpeed: number,
  rampDistance: number,
  dtSeconds: number,
): Coord => {
  const dx = target.x - pos.x;
  const dy = target.y - pos.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-6) return pos;
  const ramp = Math.min(dist / rampDistance, 1) ** 2;
  const step = Math.min(
    ramp * baseSpeed * radiusFactor(radius) * dtSeconds,
    dist,
  );
  return { x: pos.x + (dx / dist) * step, y: pos.y + (dy / dist) * step };
};

/**
 * Clamps a point into the arena, inset by `margin` (use cell radius for cells,
 * 0 for targets). A margin wider than half the arena collapses to its center.
 */
export const clampCoord = (
  pos: Coord,
  arena: ArenaConfig,
  margin = 0,
): Coord => {
  const clamp = (v: number, hi: number): number => {
    const lo = margin;
    hi -= margin;
    return hi < lo ? (lo + hi) / 2 : Math.min(Math.max(v, lo), hi);
  };
  return { x: clamp(pos.x, arena.width), y: clamp(pos.y, arena.height) };
};

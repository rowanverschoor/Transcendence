import { Coord } from "@transcendence/shared";
import { Circle } from "./bvh.js";

/** Inclusive integer in [from, to]. Consumers (geometry, hex colors) need ints. */
export const RandomFromTo = (from: number, to: number): number => {
  if (to < from) [from, to] = [to, from];
  return Math.floor(Math.random() * (to - from + 1)) + from;
};

export const RandomUpTo = (upto: number): number => {
  return RandomFromTo(0, upto);
};

export const RandomCoord = (
  width: number,
  height: number,
  margin?: number,
): Coord => {
  let xmin, xmax, ymin, ymax;
  if (margin === undefined) {
    [xmin, xmax] = [0, width];
    [ymin, ymax] = [0, height];
  } else if (margin < 0 || 0.5 <= margin)
    throw "RandomCoord: margin not in range 0 to 0.5";
  else {
    [xmin, xmax] = [width * margin, width * (1 - margin)];
    [ymin, ymax] = [height * margin, height * (1 - margin)];
  }
  return {
    x: RandomFromTo(xmin, xmax),
    y: RandomFromTo(ymin, ymax),
  };
};

export function circlesOverlap(a: Circle, b: Circle): boolean {
  const dx = a.x - b.x, dy = a.y - b.y, sum = a.r + b.r;
  return dx * dx + dy * dy <= sum * sum;
}

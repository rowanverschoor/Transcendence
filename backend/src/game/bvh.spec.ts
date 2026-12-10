import { describe, expect, it } from "vitest";
import { Circle, CircleBVH } from "./bvh.js";
import { circlesOverlap } from "./utils.js";

const LEAF_SIZES = [2, 4, 8, 16, 32];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeUniform(n: number, seed: number): Circle[] {
  const rnd = mulberry32(seed);
  const circles: Circle[] = [];
  for (let i = 0; i < n; i += 1) {
    circles.push({ x: rnd() * 1000, y: rnd() * 1000, r: 4 + rnd() * 8 });
  }
  return circles;
}

function makeDense(n: number, seed: number): Circle[] {
  const rnd = mulberry32(seed);
  const circles: Circle[] = [];
  for (let i = 0; i < n; i += 1) {
    circles.push({ x: 500 + rnd() * 200, y: 500 + rnd() * 200, r: 20 + rnd() * 40 });
  }
  return circles;
}

function makeGrid(n: number): Circle[] {
  const side = Math.ceil(Math.sqrt(n));
  const circles: Circle[] = [];
  for (let i = 0; i < n; i += 1) {
    circles.push({ x: (i % side) * 100, y: Math.floor(i / side) * 100, r: 6 });
  }
  return circles;
}

/** Exact all-pairs result, same `<=` touching convention as `circlesOverlap`. */
function brutePairs(circles: readonly Circle[]): [number, number][] {
  const pairs: [number, number][] = [];
  for (let i = 0; i < circles.length; i += 1) {
    for (let j = i + 1; j < circles.length; j += 1) {
      if (circlesOverlap(circles[i], circles[j])) pairs.push([i, j]);
    }
  }
  return pairs;
}

/** Exact result for a query circle, same `<=` convention. */
function bruteQuery(
  circles: readonly Circle[],
  qx: number,
  qy: number,
  qr: number,
  out: number[],
): void {
  out.length = 0;
  for (let i = 0; i < circles.length; i += 1) {
    if (circlesOverlap(circles[i], { x: qx, y: qy, r: qr })) out.push(i);
  }
}

function pairKey(a: number, b: number): number {
  return Math.min(a, b) * 1e7 + Math.max(a, b);
}

const datasets: { name: string; circles: Circle[] }[] = [
  { name: "uniform N=0", circles: makeUniform(0, 42) },
  { name: "uniform N=1", circles: makeUniform(1, 42) },
  { name: "uniform N=2", circles: makeUniform(2, 42) },
  { name: "uniform N=3", circles: makeUniform(3, 42) },
  { name: "uniform N=7", circles: makeUniform(7, 42) },
  { name: "uniform N=64", circles: makeUniform(64, 42) },
  { name: "uniform N=300", circles: makeUniform(300, 42) },
  { name: "dense N=100", circles: makeDense(100, 42) },
  { name: "grid N=1024", circles: makeGrid(1024) },
];

describe("CircleBVH", () => {
  it("handles an empty dataset", () => {
    const bvh = new CircleBVH();
    bvh.build([]);

    const out = [99, 98];
    bvh.queryCircle(0, 0, 100, out);
    expect(out).toEqual([]);

    let calls = 0;
    bvh.queryPairs(() => {
      calls += 1;
    });
    expect(calls).toBe(0);
  });

  it("returns the only circle it holds", () => {
    const circle = { x: 250, y: 750, r: 10 };
    const bvh = new CircleBVH();
    bvh.build([circle]);

    const out: number[] = [];
    bvh.queryCircle(circle.x, circle.y, 0, out);
    expect(out).toEqual([0]);

    bvh.queryCircle(-5000, -5000, 1, out);
    expect(out).toEqual([]);
  });

  it("terminates on 16 coincident circles and reports every pair once", () => {
    const circles: Circle[] = Array.from({ length: 16 }, () => ({ x: 100, y: 100, r: 5 }));
    const bvh = new CircleBVH();
    bvh.build(circles);

    const seen: string[] = [];
    bvh.queryPairs((a, b) => {
      seen.push(`${a}:${b}`);
    });
    expect(seen).toHaveLength(120);
    expect(new Set(seen).size).toBe(120);
  });

  it("builds and queries with leafSize=1 without hanging", () => {
    const circles = makeUniform(100, 7);
    const bvh = new CircleBVH(1);
    bvh.build(circles);

    const out: number[] = [];
    bvh.queryCircle(circles[0].x, circles[0].y, 5, out);
    expect(out.length).toBeGreaterThan(0);

    let pairs = 0;
    bvh.queryPairs(() => {
      pairs += 1;
    });
    expect(pairs).toBeGreaterThan(0);
  });

  it("reflects only the latest dataset after a rebuild", () => {
    const first = makeUniform(300, 1);
    const second = makeDense(50, 7);
    const bvh = new CircleBVH(4);

    bvh.build(first);
    const firstOut: number[] = [];
    bvh.queryCircle(first[0].x, first[0].y, 0, firstOut);
    expect(firstOut.length).toBeGreaterThan(0);

    bvh.build(second);

    const out: number[] = [];
    bvh.queryCircle(second[0].x, second[0].y, second[0].r, out);
    expect(out.every((index) => index >= 0 && index < second.length)).toBe(true);
    const exactHits: number[] = [];
    bruteQuery(second, second[0].x, second[0].y, second[0].r, exactHits);
    expect(exactHits.length).toBeGreaterThan(0);
    expect(
      new Set(out.filter((index) => circlesOverlap(second[index], second[0]))),
    ).toEqual(new Set(exactHits));

    const narrowed = new Set<number>();
    bvh.queryPairs((a, b) => {
      expect(a).toBeLessThan(second.length);
      expect(b).toBeLessThan(second.length);
      if (circlesOverlap(second[a], second[b])) narrowed.add(pairKey(a, b));
    });
    const exact = new Set(brutePairs(second).map(([a, b]) => pairKey(a, b)));
    expect(exact.size).toBeGreaterThan(0);
    expect(narrowed).toEqual(exact);
  });

  describe("matches brute force", () => {
    for (const { name, circles } of datasets) {
      for (const leafSize of LEAF_SIZES) {
        it(`${name}, leafSize=${leafSize}`, () => {
          const bvh = new CircleBVH(leafSize);
          bvh.build(circles);

          const exactPairs = new Set(brutePairs(circles).map(([a, b]) => pairKey(a, b)));

          const candidates = new Set<number>();
          const narrowed = new Set<number>();
          bvh.queryPairs((a, b) => {
            expect(a).toBeGreaterThanOrEqual(0);
            expect(b).toBeGreaterThanOrEqual(0);
            expect(a).toBeLessThan(circles.length);
            expect(b).toBeLessThan(circles.length);
            expect(a).not.toBe(b);
            candidates.add(pairKey(a, b));
            if (circlesOverlap(circles[a], circles[b])) narrowed.add(pairKey(a, b));
          });

          for (const key of exactPairs) expect(candidates.has(key)).toBe(true);
          expect(narrowed).toEqual(exactPairs);

          const rnd = mulberry32(leafSize * 1000 + circles.length);
          const out: number[] = [];
          for (let q = 0; q < 200; q += 1) {
            const qx = rnd() * 1000;
            const qy = rnd() * 1000;
            const qr = 2 + rnd() * 30;

            const exactHits: number[] = [];
            bruteQuery(circles, qx, qy, qr, exactHits);

            bvh.queryCircle(qx, qy, qr, out);
            const reported = new Set(out);
            expect(reported.size).toBe(out.length);
            for (const index of exactHits) expect(reported.has(index)).toBe(true);

            const filtered = out.filter((index) =>
              circlesOverlap(circles[index], { x: qx, y: qy, r: qr }),
            );
            expect(new Set(filtered)).toEqual(new Set(exactHits));
          }
        });
      }
    }
  });
});

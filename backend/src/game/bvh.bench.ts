import { bench, describe } from "vitest";
import { Circle, CircleBVH } from "./bvh.js";
import { circlesOverlap } from "./utils.js";

const LEAF_SIZES = [2, 4, 8, 16, 32];
const QUERY_RADIUS = 8;

let sink = 0;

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

function makeGrid(n: number): Circle[] {
  const side = Math.ceil(Math.sqrt(n));
  const circles: Circle[] = [];
  for (let i = 0; i < n; i += 1) {
    circles.push({ x: (i % side) * 100, y: Math.floor(i / side) * 100, r: 6 });
  }
  return circles;
}

/** All `i < j` pairs within touching distance; same `<=` convention as `circlesOverlap`. */
function brutePairs(circles: readonly Circle[], onPair: (a: number, b: number) => void): void {
  for (let i = 0; i < circles.length; i += 1) {
    for (let j = i + 1; j < circles.length; j += 1) {
      if (circlesOverlap(circles[i], circles[j])) onPair(i, j);
    }
  }
}

function bruteQuery(
  circles: readonly Circle[],
  qx: number,
  qy: number,
  qr: number,
  onHit: (index: number) => void,
): void {
  for (let i = 0; i < circles.length; i += 1) {
    if (circlesOverlap(circles[i], { x: qx, y: qy, r: qr })) onHit(i);
  }
}

interface Dataset {
  name: string;
  circles: Circle[];
}

const datasets: Dataset[] = [
  { name: "uniform N=200", circles: makeUniform(200, 42) },
  { name: "uniform N=1000", circles: makeUniform(1000, 42) },
  { name: "uniform N=4000", circles: makeUniform(4000, 42) },
  { name: "grid N=1024", circles: makeGrid(1024) },
];

for (const { name, circles } of datasets) {
  describe(`queryPairs: BVH vs brute force (${name})`, () => {
    bench("brute force", () => {
      let hits = 0;
      brutePairs(circles, () => {
        hits += 1;
      });
      sink += hits;
    });

    for (const leafSize of LEAF_SIZES) {
      const bvh = new CircleBVH(leafSize);
      bench(`bvh leafSize=${leafSize}`, () => {
        let hits = 0;
        bvh.build(circles);
        bvh.queryPairs((a, b) => {
          if (circlesOverlap(circles[a], circles[b])) hits += 1;
        });
        sink += hits;
      });
    }
  });
}

{
  const { circles } = datasets[2];
  const queries: [number, number][] = [];
  const rnd = mulberry32(7);
  for (let q = 0; q < 50; q += 1) queries.push([rnd() * 1000, rnd() * 1000]);

  describe("queryCircle x50: BVH vs brute force (uniform N=4000)", () => {
    bench("brute force", () => {
      let hits = 0;
      for (const [qx, qy] of queries) {
        bruteQuery(circles, qx, qy, QUERY_RADIUS, () => {
          hits += 1;
        });
      }
      sink += hits;
    });

    for (const leafSize of LEAF_SIZES) {
      const bvh = new CircleBVH(leafSize);
      bvh.build(circles);
      const out: number[] = [];
      bench(`bvh leafSize=${leafSize}`, () => {
        for (const [qx, qy] of queries) {
          bvh.queryCircle(qx, qy, QUERY_RADIUS, out);
          sink += out.length;
        }
      });
    }
  });
}

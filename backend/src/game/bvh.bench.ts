import { bench, describe } from "vitest";
import { Circle, CircleBVH } from "./bvh.js";
import { circlesOverlap } from "./utils.js";

// Env knobs (all optional):
//   BVH_LEAF_SIZE=<n>  restrict every bench to this single leaf size
//   BVH_DIAG=1         print candidate-precision diagnostics before benches run
//   BVH_CPU_PROF=1     set by `npm run bench:prof`; CPU-profiles the worker
//                      into backend/bench-prof/

const ALL_LEAF_SIZES = [2, 4, 8, 16, 32];

const leafSizeEnv = process.env.BVH_LEAF_SIZE;
const LEAF_SIZES =
  leafSizeEnv === undefined ? ALL_LEAF_SIZES : [Number(leafSizeEnv)];
if (
  leafSizeEnv !== undefined &&
  (!Number.isInteger(LEAF_SIZES[0]) || LEAF_SIZES[0] < 1)
) {
  throw new Error(
    `BVH_LEAF_SIZE must be a positive integer, got: ${leafSizeEnv}`,
  );
}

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

const QUERY_CIRCLE_DATASET = datasets[2];
const QUERIES: [number, number][] = [];
{
  const rnd = mulberry32(7);
  for (let q = 0; q < 50; q += 1) QUERIES.push([rnd() * 1000, rnd() * 1000]);
}

// Diagnostics: how many AABB candidates the exact test rejects. This explains
// why smaller leaf sizes win queryPairs and is invisible in timing output.
if (process.env.BVH_DIAG === "1") {
  for (const { name, circles } of datasets) {
    for (const leafSize of LEAF_SIZES) {
      const bvh = new CircleBVH(leafSize);
      bvh.build(circles);
      let candidates = 0;
      let overlaps = 0;
      bvh.queryPairs((a, b) => {
        candidates += 1;
        if (circlesOverlap(circles[a], circles[b])) overlaps += 1;
      });
      const pct =
        candidates === 0
          ? "n/a"
          : `${((100 * overlaps) / candidates).toFixed(1)}%`;
      console.info(
        `[diag] queryPairs ${name} leafSize=${leafSize}: candidates=${candidates} overlaps=${overlaps} precision=${pct}`,
      );
    }
  }
  const { circles } = QUERY_CIRCLE_DATASET;
  for (const leafSize of LEAF_SIZES) {
    const bvh = new CircleBVH(leafSize);
    bvh.build(circles);
    const out: number[] = [];
    let returned = 0;
    let exact = 0;
    for (const [qx, qy] of QUERIES) {
      bvh.queryCircle(qx, qy, QUERY_RADIUS, out);
      returned += out.length;
      for (const i of out) {
        if (circlesOverlap(circles[i], { x: qx, y: qy, r: QUERY_RADIUS })) {
          exact += 1;
        }
      }
    }
    const pct =
      returned === 0 ? "n/a" : `${((100 * exact) / returned).toFixed(1)}%`;
    console.info(
      `[diag] queryCircle uniform N=4000 leafSize=${leafSize}: returned=${returned} exact=${exact} precision=${pct}`,
    );
  }
}

// Build cost is benchmarked separately so every query benchmark times the query
// path only, the same way the brute-force benchmarks do.
for (const { name, circles } of datasets) {
  describe(`build (${name})`, () => {
    for (const leafSize of LEAF_SIZES) {
      const bvh = new CircleBVH(leafSize);
      bench(`bvh leafSize=${leafSize}`, () => {
        bvh.build(circles);
      });
    }
  });
}

for (const { name, circles } of datasets) {
  describe(`queryPairs: BVH vs brute force (${name})`, () => {
    bench(
      "brute force",
      () => {
        let hits = 0;
        brutePairs(circles, () => {
          hits += 1;
        });
        sink += hits;
      },
      // Floor the sample count: at uniform N=4000 one op takes ~146 ms, so the
      // default 500 ms budget yields ~3 samples. `iterations` is the minimum
      // sample count tinybench enforces even after `time` elapses.
      { iterations: 30 },
    );

    for (const leafSize of LEAF_SIZES) {
      const bvh = new CircleBVH(leafSize);
      bvh.build(circles);
      bench(`bvh leafSize=${leafSize}`, () => {
        let hits = 0;
        bvh.queryPairs((a, b) => {
          if (circlesOverlap(circles[a], circles[b])) hits += 1;
        });
        sink += hits;
      });
    }
  });
}

{
  const { circles } = QUERY_CIRCLE_DATASET;

  describe("queryCircle x50: BVH vs brute force (uniform N=4000)", () => {
    bench("brute force", () => {
      let hits = 0;
      for (const [qx, qy] of QUERIES) {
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
        for (const [qx, qy] of QUERIES) {
          bvh.queryCircle(qx, qy, QUERY_RADIUS, out);
          sink += out.length;
        }
      });
    }
  });
}

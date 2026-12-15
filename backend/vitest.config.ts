import { defineConfig } from "vitest/config";

const profileWorker = process.env.BVH_CPU_PROF === "1";
const profDir = new URL("./bench-prof", import.meta.url).pathname;

export default defineConfig({
  test: {
    coverage: {
      provider: "v8",
      include: ["src/**"],
      exclude: ["**/*.spec.ts"],
    },
    ...(profileWorker
      ? {
          // One worker, one .cpuprofile: bench attribution stays unambiguous.
          fileParallelism: false,
          execArgv: [
            "--cpu-prof",
            `--cpu-prof-dir=${profDir}`,
            "--cpu-prof-interval=100",
          ],
        }
      : {}),
  },
});

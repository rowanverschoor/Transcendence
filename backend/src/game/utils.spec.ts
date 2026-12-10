import { afterEach, describe, expect, it, vi } from "vitest";
import { RandomFromTo, RandomUpTo, circlesOverlap } from "./utils.js";

afterEach(() => vi.restoreAllMocks());

describe("RandomFromTo", () => {
  it("stays within the inclusive bounds over many trials", () => {
    for (let i = 0; i < 1000; i += 1) {
      const value = RandomFromTo(-3, 7);
      expect(value).toBeGreaterThanOrEqual(-3);
      expect(value).toBeLessThanOrEqual(7);
      expect(Number.isInteger(value));
    }
  });

  it("hits both bounds inclusively", () => {
    expect(RandomFromTo(5, 5)).toBe(5);
    vi.spyOn(Math, "random").mockReturnValueOnce(0);
    expect(RandomFromTo(10, 20)).toBe(10);
    vi.spyOn(Math, "random").mockReturnValueOnce(0.999999);
    expect(RandomFromTo(10, 20)).toBe(20);
  });
});

describe("circlesOverlap", () => {
  it("rejects separated circles", () => {
    expect(circlesOverlap({ x: 0, y: 0, r: 1 }, { x: 10, y: 0, r: 1 })).toBe(false);
  });

  it("accepts overlapping circles", () => {
    expect(circlesOverlap({ x: 0, y: 0, r: 2 }, { x: 3, y: 0, r: 2 })).toBe(true);
  });

  it("accepts exactly touching circles", () => {
    expect(circlesOverlap({ x: 0, y: 0, r: 2 }, { x: 5, y: 0, r: 3 })).toBe(true);
  });

  it("accepts identical concentric circles", () => {
    expect(circlesOverlap({ x: 1, y: 1, r: 5 }, { x: 1, y: 1, r: 5 })).toBe(true);
  });

  it("accepts a circle contained inside another", () => {
    expect(circlesOverlap({ x: 0, y: 0, r: 10 }, { x: 1, y: 0, r: 1 })).toBe(true);
  });

  it("accepts two zero-radius circles at the same point", () => {
    expect(circlesOverlap({ x: 0, y: 0, r: 0 }, { x: 0, y: 0, r: 0 })).toBe(true);
  });
});

describe("RandomUpTo", () => {
  it("stays within the inclusive bounds over many trails", () => {
    for (let i = 0; i < 1000; i += 1) {
      const value = RandomUpTo(10);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).lessThanOrEqual(10);
      expect(Number.isInteger(value));
    }
  });

  it("hits both bounds inclusively", () => {
    expect(RandomUpTo(0)).toBe(0);
    vi.spyOn(Math, "random").mockReturnValueOnce(0.999999);
    expect(RandomUpTo(10)).toBe(10);
  });
});

import { describe, expect, it } from "vitest";

import { choiceRefractionMap, choiceSpringDuration, choiceSpringFrames } from "./choiceGlass.js";

function transforms(dx: number, dy: number, scaleX = 1, scaleY = 1) {
  return choiceSpringFrames({ dx, dy, scaleX, scaleY, filter: "none" })
    .filter((frame) => frame.transform)
    .map((frame) => String(frame.transform).match(/-?[\d.]+(?:e[+-]?\d+)?/g)!.map(Number));
}

describe("choice glass optics", () => {
  it("keeps the lens centre neutral and bends opposite edges symmetrically", () => {
    const map = choiceRefractionMap(240, 48, 12);
    const pixel = (x: number, y: number) => Array.from(map.pixels.slice((y * map.width + x) * 4, (y * map.width + x) * 4 + 4));
    expect(pixel(120, 24)).toEqual([128, 128, 128, 255]);
    const left = pixel(5, 24);
    const right = pixel(234, 24);
    expect(left[0]).toBeGreaterThan(166);
    expect(right[0]).toBeLessThan(90);
    expect(left[0]! + right[0]!).toBe(256);
    expect(left[1]).toBe(128);
    expect(pixel(120, 5)[1]).toBeGreaterThan(166);
    expect(pixel(120, 42)[1]).toBeLessThan(90);
  });

  it("follows rounded corners with both displacement channels and leaves outside neutral", () => {
    const map = choiceRefractionMap(100, 60, 20);
    expect(Array.from(map.pixels.slice(0, 4))).toEqual([128, 128, 128, 255]);
    const corner = (8 * map.width + 8) * 4;
    expect(map.pixels[corner]).toBeGreaterThan(156);
    expect(map.pixels[corner + 1]).toBeGreaterThan(156);
  });

  it("bounds map allocation and handles tiny geometry", () => {
    const large = choiceRefractionMap(1600, 200, 20);
    expect(large.width).toBe(640);
    expect(large.height).toBe(80);
    expect(large.pixels.length).toBe(640 * 80 * 4);
    expect(choiceRefractionMap(0, 0, 0).pixels.length).toBe(4);
  });
});

describe("choice spring settling", () => {
  it("starts at the sampled rectangle and finishes exactly on the target", () => {
    const samples = transforms(300, -80, 1.4, 0.8);
    expect(samples[0]).toEqual([300, -80, 1.4, 0.8]);
    expect(samples.at(-1)).toEqual([0, 0, 1, 1]);
  });

  it("bounces in position and size while bounding overshoot on long moves", () => {
    const samples = transforms(900, 0);
    expect(samples.some(([x]) => x! < -1)).toBe(true);
    expect(Math.min(...samples.map(([x]) => x!))).toBeGreaterThan(-6);
    expect(samples.some(([, , sx]) => sx! > 1.015)).toBe(true);
    expect(samples.some(([, , sx]) => sx! < 1)).toBe(true);
    expect(samples.every(([, , sx, sy]) => Math.abs(sx! - 1) < 0.035 && Math.abs(sy! - 1) < 0.035)).toBe(true);
  });

  it("keeps vertical/grid settling bounded and full-width resizing positive", () => {
    const vertical = transforms(0, 500);
    expect(vertical.every(([x]) => x === 0)).toBe(true);
    expect(Math.min(...vertical.map(([, y]) => y!))).toBeGreaterThan(-6);
    const grid = transforms(-400, -200, 4, 0.2);
    expect(grid.every(([, , sx, sy]) => sx! > 0 && sy! > 0)).toBe(true);
    expect(Math.max(...grid.map(([x, y]) => x! > 0 || y! > 0 ? Math.hypot(x!, y!) : 0))).toBeLessThan(6);
    expect(Math.min(...grid.map(([, , sx]) => sx!))).toBeGreaterThan(0.96);
  });

  it("preserves interrupted blur and sharpens at 200 ms before settling ends", () => {
    const frames = choiceSpringFrames({ dx: 40, dy: 0, scaleX: 1, scaleY: 1, filter: "blur(2px)" });
    expect(frames[0]?.filter).toBe("blur(2px)");
    expect(frames.find((frame) => frame.offset === 200 / choiceSpringDuration)?.filter).toBe("none");
    expect(frames.at(-1)?.filter).toBe("none");
    expect(frames.map((frame) => frame.offset)).toEqual(frames.map((frame) => frame.offset).sort((a, b) => Number(a) - Number(b)));
  });
});

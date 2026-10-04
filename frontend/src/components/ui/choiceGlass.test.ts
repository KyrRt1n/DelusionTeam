import { describe, expect, it } from "vitest";

import { choiceRefractionMap, choiceSpringDuration, choiceSpringFrames } from "./choiceGlass.js";

function transforms(dx: number, dy: number, scaleX = 1, scaleY = 1, width = 240, height = 48, landFromExpanded = false) {
  return choiceSpringFrames({ dx, dy, scaleX, scaleY, width, height, filter: "none", landFromExpanded })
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

  it("refracts along asymmetric velocity corners instead of the old symmetric rim", () => {
    const symmetric = choiceRefractionMap(100, 60, 18);
    const asymmetric = choiceRefractionMap(100, 60, 18, [10, 24, 24, 10]);
    const pixel = (map: typeof symmetric, x: number, y: number) => Array.from(map.pixels.slice((y * map.width + x) * 4, (y * map.width + x) * 4 + 4));
    expect(pixel(asymmetric, 5, 5)).not.toEqual(pixel(symmetric, 5, 5));
    expect(pixel(asymmetric, 94, 5)).not.toEqual(pixel(asymmetric, 5, 5));
    expect(pixel(asymmetric, 50, 30)).toEqual([128, 128, 128, 255]);
    expect(asymmetric.pixels.length).toBe(symmetric.pixels.length);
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
    expect(samples.every(([, , sx, sy]) => Math.abs(sx! - 1) * 240 < 12.01 && Math.abs(sy! - 1) * 48 < 12.01)).toBe(true);
  });

  it.each([[300, 0], [0, 300], [-240, -160]])("arrives enlarged in both axes then adheres for direction %j", (dx, dy) => {
    const samples = transforms(dx, dy);
    const arrival = samples.slice(6, 11);
    expect(arrival.some(([, , sx, sy]) => sx! > 1.03 && sy! > 1.03)).toBe(true);
    expect(arrival.every(([, , sx, sy]) => sx! > 1 && sy! > 1)).toBe(true);
    expect(samples[0]).toEqual([dx, dy, 1, 1]);
    expect(samples.every(([, , sx, sy]) => (sx! - 1) * 240 < 12.01 && (sy! - 1) * 48 < 12.01)).toBe(true);
    const settling = samples.slice(20);
    expect(settling.every(([, , sx, sy]) => Math.abs(sx! - 1) * 240 < 0.8 && Math.abs(sy! - 1) * 48 < 0.8)).toBe(true);
    expect(settling.some(([, , sx, sy]) => sx! < 1 && sy! < 1)).toBe(true);
    expect(samples.at(-1)).toEqual([0, 0, 1, 1]);
  });

  it.each([[240, 48], [812, 48], [136, 48], [132, 132]])("expands equally in pixels for a %i by %i choice", (width, height) => {
    const samples = transforms(300, 0, 1, 1, width, height);
    const growth = samples.map(([, , sx, sy]) => [(sx! - 1) * width, (sy! - 1) * height]);
    growth.forEach(([x, y]) => expect(x).toBeCloseTo(y!, 6));
    const arrival = growth.slice(6, 11);
    expect(Math.max(...arrival.map(([x]) => x!))).toBeGreaterThan(11);
    expect(Math.max(...growth.map(([x]) => x!))).toBeLessThanOrEqual(12);
    expect(growth.at(-1)).toEqual([0, 0]);
  });

  it.each([
    [196 / 812, 1, 812, 48], [812 / 196, 1, 196, 48],
    [1, 1.5, 400, 120], [1, 2, 136, 48],
  ])("keeps landing growth equal after resizing from %j x %j", (scaleX, scaleY, width, height) => {
    const arrival = transforms(300, 80, scaleX, scaleY, width, height).slice(6, 11);
    arrival.forEach(([, , sx, sy]) => {
      expect((sx! - 1) * width).toBeCloseTo((sy! - 1) * height, 6);
      expect((sx! - 1) * width).toBeGreaterThan(9);
    });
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

  it.each([[812, 48], [196, 132], [36, 24], [132, 132]])("lands a held %i by %i lens without another enlargement pulse", (width, height) => {
    const samples = transforms(80, -40, (width + 12) / width, (height + 12) / height, width, height, true);
    const growth = samples.map(([, , sx, sy]) => [(sx! - 1) * width, (sy! - 1) * height]);
    expect(growth[0]?.[0]).toBeCloseTo(12, 8);
    expect(growth[0]?.[1]).toBeCloseTo(12, 8);
    growth.forEach(([x, y]) => expect(x).toBeCloseTo(y!, 8));
    expect(Math.max(...growth.map(([x]) => x!))).toBeLessThanOrEqual(12.00000001);
    // During arrival the held lens shrinks to fit; it does not replay the click pulse.
    expect(growth.slice(6, 11).every(([x]) => x! < 1)).toBe(true);
    expect(growth.some(([x]) => x! < 0)).toBe(true);
    expect(Math.min(...growth.map(([x]) => x!))).toBeGreaterThan(-0.8);
    expect(samples.some(([x, y]) => x! < 0 && y! > 0)).toBe(true);
    expect(samples.at(-1)).toEqual([0, 0, 1, 1]);
  });

  it("preserves interrupted blur and sharpens at 200 ms before settling ends", () => {
    const frames = choiceSpringFrames({ dx: 40, dy: 0, scaleX: 1, scaleY: 1, width: 240, height: 48, filter: "blur(2px)" });
    expect(frames[0]?.filter).toBe("blur(2px)");
    expect(frames.find((frame) => frame.offset === 200 / choiceSpringDuration)?.filter).toBe("none");
    expect(frames.at(-1)?.filter).toBe("none");
    expect(frames.map((frame) => frame.offset)).toEqual(frames.map((frame) => frame.offset).sort((a, b) => Number(a) - Number(b)));
  });
});

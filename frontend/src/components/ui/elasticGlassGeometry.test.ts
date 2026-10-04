import { describe, expect, it } from "vitest";

import { elasticGlassGeometry, elasticGlassSpringFrames } from "./elasticGlassGeometry.js";

describe("bounded glass elasticity", () => {
  it.each([[300, 80], [812, 48], [36, 24], [390, 70]])("bounds actual X/Y pixel growth at %i × %i", (width, height) => {
    const small = elasticGlassGeometry({ dx: 25, dy: -25, width, height });
    const large = elasticGlassGeometry({ dx: 10000, dy: -10000, width, height });
    expect((large.scaleX - 1) * width).toBeLessThanOrEqual(12.000001);
    expect((large.scaleY - 1) * height).toBeLessThanOrEqual(12.000001);
    expect(large.scaleX).toBeLessThanOrEqual(1.140001);
    expect(large.scaleY).toBeLessThanOrEqual(1.140001);
    expect(small.scaleX).toBeGreaterThan(1);
    expect(small.scaleX).toBeLessThan(large.scaleX);
    expect(small.transformOrigin).toBe("0% 100%");
  });

  it("does not stretch an unblocked axis and anchors the opposite edge", () => {
    const result = elasticGlassGeometry({ dx: 0, dy: 50, width: 300, height: 80 });
    expect(result.scaleX).toBe(1);
    expect(result.scaleY).toBeGreaterThan(1);
    expect(result.transformOrigin).toBe("50% 0%");
    expect(elasticGlassGeometry({ dx: -50, dy: 0, width: 300, height: 80 }).transformOrigin).toBe("100% 50%");
  });

  it("returns identity for empty or invalid geometry", () => {
    expect(elasticGlassGeometry({ dx: 0, dy: 0, width: 200, height: 50 }).transform).toBe("scale(1, 1)");
    expect(elasticGlassGeometry({ dx: NaN, dy: 200, width: 0, height: NaN }).transform).toBe("scale(1, 1)");
  });

  it("springs from the actual stretch through a small recoil to the exact resting shape", () => {
    const { scaleX, scaleY } = elasticGlassGeometry({ dx: 150, dy: -150, width: 300, height: 80 });
    const frames = elasticGlassSpringFrames(scaleX, scaleY);
    expect(frames[0]?.transform).toBe(`scale(${scaleX}, ${scaleY})`);
    expect(frames.at(-1)).toEqual({ transform: "scale(1, 1)", offset: 1 });
    const scales = frames.map((frame) => String(frame.transform).match(/scale\(([^,]+), ([^)]+)\)/)?.slice(1).map(Number) ?? []);
    expect(scales.some((scale) => (scale[0] ?? 1) < 1)).toBe(true);
    scales.forEach(([sx = 1, sy = 1]) => {
      expect(sx).toBeGreaterThan(0.99);
      expect(sy).toBeGreaterThan(0.98);
      expect(sx).toBeLessThanOrEqual(scaleX);
      expect(sy).toBeLessThanOrEqual(scaleY);
    });
  });
});

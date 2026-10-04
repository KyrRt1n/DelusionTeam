import { describe, expect, it } from "vitest";
import { createGlassVelocity, velocityGlassShape } from "./glassVelocity.js";

describe("glass velocity", () => {
  it("smooths signed pointer speed and decays while the pointer is stationary", () => {
    const velocity = createGlassVelocity();
    expect(velocity.at(0)).toEqual({ x: 0, y: 0 });
    velocity.sample(0, 0, 0);
    velocity.sample(24, -12, 16);
    const moving = velocity.at(16);
    expect(moving.x).toBeGreaterThan(0.4);
    expect(moving.x).toBeLessThan(1.5);
    expect(moving.y).toBeCloseTo(-moving.x / 2);
    expect(velocity.at(76).x).toBeLessThan(moving.x / 2);
    expect(velocity.at(176)).toEqual({ x: 0, y: 0 });
  });

  it("ignores stale/invalid samples and resets after a long pause or a new gesture", () => {
    const velocity = createGlassVelocity();
    velocity.sample(0, 0, 0);
    velocity.sample(10000, 10000, 8);
    const moving = velocity.at(8);
    expect(moving.x).toBeLessThan(2.4);
    velocity.sample(-10000, 0, 8);
    velocity.sample(NaN, 0, 9);
    expect(velocity.at(8)).toEqual(moving);
    expect(velocity.at(NaN)).toEqual({ x: 0, y: 0 });
    velocity.sample(20000, 0, 200);
    expect(velocity.at(200)).toEqual({ x: 0, y: 0 });
    velocity.sample(19980, 0, 216);
    expect(velocity.at(216).x).toBeLessThan(0);
    velocity.reset();
    expect(velocity.at(216)).toEqual({ x: 0, y: 0 });
  });

  it("rounds the leading edge, stretches the trailing edge and reverses with direction", () => {
    const right = velocityGlassShape(240, 60, 18, { x: 2, y: 0 })!;
    const left = velocityGlassShape(240, 60, 18, { x: -2, y: 0 })!;
    expect(right.corners[1]).toBeGreaterThan(18);
    expect(right.corners[0]).toBeLessThan(18);
    expect(left.corners).toEqual([right.corners[1], right.corners[0], right.corners[3], right.corners[2]]);
    expect(right.scaleX).toBeGreaterThan(1);
    expect(right.scaleY).toBeLessThan(1);
    const down = velocityGlassShape(60, 240, 18, { x: 0, y: 2 })!;
    expect(down.corners[2]).toBeGreaterThan(down.corners[1]);
    expect(down.scaleY).toBe(right.scaleX);
    expect(down.scaleX).toBe(right.scaleY);
  });

  it.each([[812, 48], [36, 24], [132, 132]])("bounds deformation in pixels for a %i by %i lens", (width, height) => {
    const shape = velocityGlassShape(width, height, 18, { x: 100, y: 0 })!;
    expect((shape.scaleX - 1) * width).toBeLessThanOrEqual(9.001);
    expect((1 - shape.scaleY) * height).toBeLessThanOrEqual(3.501);
    expect(shape.corners.every((radius) => radius >= 0 && radius <= Math.min(width, height) / 2)).toBe(true);
    expect(velocityGlassShape(width, height, 18, { x: 0.02, y: 0 })).toBeNull();
  });

  it("has visible deformation at an ordinary drag speed without growing with tile width", () => {
    const ordinary = velocityGlassShape(240, 60, 18, { x: 0.6, y: 0 })!;
    const wide = velocityGlassShape(812, 60, 18, { x: 0.6, y: 0 })!;
    const stretch = (ordinary.scaleX - 1) * 240;
    expect(stretch).toBeGreaterThan(5);
    expect(stretch).toBeLessThan(6);
    expect((1 - ordinary.scaleY) * 60).toBeGreaterThan(2);
    expect(ordinary.corners[1] - ordinary.corners[0]).toBeGreaterThan(10);
    expect((wide.scaleX - 1) * 812).toBeCloseTo(stretch);
  });

  it("rejects non-finite and empty geometry", () => {
    expect(velocityGlassShape(0, 60, 18, { x: 1, y: 0 })).toBeNull();
    expect(velocityGlassShape(100, 60, 18, { x: Infinity, y: 0 })).toBeNull();
  });
});

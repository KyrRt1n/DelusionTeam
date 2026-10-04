export type GlassCorners = readonly [number, number, number, number];
type Velocity = { x: number; y: number };

/** Smooth pointer samples in px/ms; a pause must not become an acceleration. */
export function createGlassVelocity() {
  let last: { x: number; y: number; time: number } | null = null;
  let velocity: Velocity = { x: 0, y: 0 };
  return {
    reset() { last = null; velocity = { x: 0, y: 0 }; },
    sample(x: number, y: number, time: number) {
      if (![x, y, time].every(Number.isFinite)) return;
      if (last) {
        const dt = time - last.time;
        if (dt <= 0) return;
        if (dt > 96) velocity = { x: 0, y: 0 };
        else {
          const blend = 1 - Math.exp(-dt / 32);
          const limit = (value: number) => Math.max(-2.4, Math.min(2.4, value));
          velocity = { x: velocity.x + (limit((x - last.x) / Math.max(dt, 8)) - velocity.x) * blend, y: velocity.y + (limit((y - last.y) / Math.max(dt, 8)) - velocity.y) * blend };
        }
      }
      last = { x, y, time };
    },
    at(time: number): Velocity {
      const age = last && Number.isFinite(time) ? Math.max(0, time - last.time) : Infinity;
      const decay = age < 160 ? Math.exp(-age / 55) : 0;
      const x = velocity.x * decay;
      const y = velocity.y * decay;
      return Math.hypot(x, y) >= 0.04 ? { x, y } : { x: 0, y: 0 };
    },
  };
}

/** Pixel-bounded elongation and asymmetric corners keep thin/wide glass gentle. */
export function velocityGlassShape(width: number, height: number, radius: number, velocity: Velocity) {
  const speed = Math.hypot(velocity.x, velocity.y);
  if (!Number.isFinite(speed) || speed < 0.04 || !Number.isFinite(width + height + radius) || width <= 0 || height <= 0) return null;
  const nx = velocity.x / speed;
  const ny = velocity.y / speed;
  const pressure = 1 - Math.exp(-speed / 0.65);
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => {
    const facing = (x! * nx + y! * ny) / Math.SQRT2;
    const bend = facing > 0 ? 14 * facing : 11 * facing;
    return Math.round(Math.max(0, Math.min(Math.min(width, height) / 2, radius + bend * pressure)) * 2) / 2;
  }) as [number, number, number, number];
  return {
    corners,
    borderRadius: corners.map((value) => `${value}px`).join(" "),
    scaleX: 1 + (9 * Math.abs(nx) - 3.5 * Math.abs(ny)) * pressure / Math.max(width, 36),
    scaleY: 1 + (9 * Math.abs(ny) - 3.5 * Math.abs(nx)) * pressure / Math.max(height, 36),
  };
}

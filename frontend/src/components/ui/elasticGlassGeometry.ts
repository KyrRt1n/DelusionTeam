type ElasticGlassBounds = { dx: number; dy: number; width: number; height: number };

export function elasticGlassGeometry({ dx, dy, width, height }: ElasticGlassBounds) {
  const scale = (delta: number, size: number) => {
    if (!Number.isFinite(delta) || !Number.isFinite(size) || size <= 0) return 1;
    const limit = Math.min(12, size * 0.14);
    return 1 + limit * (1 - Math.exp(-Math.abs(delta) / 80)) / size;
  };
  const origin = (delta: number) => delta > 0 ? "0%" : delta < 0 ? "100%" : "50%";
  const scaleX = scale(dx, width);
  const scaleY = scale(dy, height);
  return { scaleX, scaleY, transform: `scale(${scaleX}, ${scaleY})`, transformOrigin: `${origin(dx)} ${origin(dy)}` };
}

export function elasticGlassSpringResponse(t: number) {
  return t >= 1 ? 0 : Math.exp(-8 * t) * (Math.cos(11 * t) + 0.7 * Math.sin(11 * t));
}

export function elasticGlassSpringFrames(scaleX: number, scaleY: number): Keyframe[] {
  return Array.from({ length: 17 }, (_, index) => {
    const t = index / 16;
    const response = elasticGlassSpringResponse(t);
    return { transform: `scale(${1 + (scaleX - 1) * response}, ${1 + (scaleY - 1) * response})`, offset: t };
  });
}

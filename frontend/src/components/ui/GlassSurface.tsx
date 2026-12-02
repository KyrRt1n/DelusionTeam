import { useEffect, useId, useRef, type HTMLAttributes } from "react";

import { choiceRefractionMap } from "./choiceGlass.js";
import ChromaticRefraction from "./ChromaticRefraction.js";

type GlassSurfaceProps = HTMLAttributes<HTMLDivElement> & { blur?: number; elastic?: boolean };

type NavigatorWithBrands = Navigator & { userAgentData?: { brands?: ReadonlyArray<{ brand: string }> } };

/**
 * Only Chromium renders `backdrop-filter: url(#svg)`. WebKit and Gecko drop the whole declaration
 * (and `CSS.supports` can still say yes), so other engines keep the plain CSS blur from polish.css.
 */
function supportsSvgBackdropFilter() {
  if (typeof navigator === "undefined") return false;
  const brands = (navigator as NavigatorWithBrands).userAgentData?.brands ?? [];
  return brands.some(({ brand }) => brand === "Chromium");
}

export default function GlassSurface({ children, className = "", blur = 0.7, elastic = true, ...props }: GlassSurfaceProps) {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const lensRef = useRef<HTMLSpanElement>(null);
  const filterRef = useRef<SVGFilterElement>(null);
  const mapRef = useRef<SVGFEImageElement>(null);
  const filterId = `surface-glass-${useId().replace(/:/g, "")}`;

  useEffect(() => {
    const surface = surfaceRef.current;
    const lens = lensRef.current;
    if (!surface || !lens || !supportsSvgBackdropFilter()) return;
    lens.classList.add("has-refraction");
    let geometry = "";
    const update = () => {
      const width = surface.offsetWidth;
      const height = surface.offsetHeight;
      const radius = parseFloat(getComputedStyle(surface).borderRadius) || 20;
      const nextGeometry = `${width},${height},${radius}`;
      if (!width || !height || geometry === nextGeometry) return;
      const map = choiceRefractionMap(width, height, radius);
      const canvas = document.createElement("canvas");
      canvas.width = map.width;
      canvas.height = map.height;
      const context = canvas.getContext("2d");
      if (!context || !mapRef.current || !filterRef.current) return;
      const pixels = context.createImageData(map.width, map.height);
      pixels.data.set(map.pixels);
      context.putImageData(pixels, 0, 0);
      mapRef.current.setAttribute("href", canvas.toDataURL());
      [filterRef.current, mapRef.current].forEach((element) => {
        element.setAttribute("width", String(width));
        element.setAttribute("height", String(height));
      });
      lens.style.setProperty("--surface-refraction", `url("#${filterId}")`);
      geometry = nextGeometry;
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(surface);
    return () => observer.disconnect();
  }, [filterId]);

  return (
    <div ref={surfaceRef} className={`glass-surface ${className}`} data-glass-elastic={elastic} {...props}>
      <svg className="glass-defs" width="0" height="0" aria-hidden="true" focusable="false">
        <defs><filter ref={filterRef} id={filterId} x="0" y="0" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
          <feImage ref={mapRef} x="0" y="0" preserveAspectRatio="none" result="rim" />
          <feGaussianBlur in="SourceGraphic" stdDeviation={blur} result="backdrop" />
          <ChromaticRefraction input="backdrop" />
        </filter></defs>
      </svg>
      <span ref={lensRef} className="glass-lens" aria-hidden="true" />
      <div className="glass-content">{children}</div>
    </div>
  );
}

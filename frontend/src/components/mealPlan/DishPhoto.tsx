import GlassSurface from "../ui/GlassSurface.js";

type DishPhotoProps = { src: string; alt: string; className: string; badges: readonly string[] };

export default function DishPhoto({ src, alt, className, badges }: DishPhotoProps) {
  return (
    <div className="dish-photo-frame">
      <img className={className} src={src} alt={alt} />
      <div className="dish-photo-badges">
        {badges.map((badge) => <GlassSurface key={badge} className="photo-glass-badge">{badge}</GlassSurface>)}
      </div>
    </div>
  );
}

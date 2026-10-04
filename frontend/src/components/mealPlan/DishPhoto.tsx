import GlassSurface from "../ui/GlassSurface.js";

type DishPhotoProps = { src: string; alt: string; className: string; badges: readonly string[]; dish: "chicken" | "omelette" };

export default function DishPhoto({ src, alt, className, badges, dish }: DishPhotoProps) {
  return (
    <div className="dish-photo-frame">
      <img data-dish-photo={dish} className={className} src={src} alt={alt} />
      <div className="dish-photo-badges">
        {badges.map((badge) => <GlassSurface key={badge} className="photo-glass-badge" elastic={false}>{badge}</GlassSurface>)}
      </div>
    </div>
  );
}

import { useState } from "react";

import { AppIcon } from "../ui/AppIcon.js";

type ProductPhotoProps = { src: string | null | undefined; name: string; className: string; iconSize?: number };

/** Store photo of a product, or the package icon when there is none or it fails to load. */
export default function ProductPhoto({ src, name, className, iconSize = 24 }: ProductPhotoProps) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return <span className={`${className} ${className}--empty`} aria-hidden="true"><AppIcon name="package" size={iconSize} /></span>;
  }
  // Photos come only from the store's own image host over https (checked by the backend and the client).
  return <img className={className} src={src} alt="" title={name} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />;
}

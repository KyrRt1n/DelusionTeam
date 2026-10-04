import { AppIcon, type AppIconName } from "../ui/AppIcon.js";
import type { ReactNode } from "react";

export type SystemStateTone = "neutral" | "warning" | "danger" | "success";

export default function SystemState({ icon, title, description, tone = "neutral", children }: { icon: AppIconName; title: string; description: string; tone?: SystemStateTone; children?: ReactNode }) {
  return (
    <article className={`system-state system-state-${tone}`}>
      <span className="system-state-icon" aria-hidden="true"><AppIcon name={icon} /></span>
      <div><strong>{title}</strong><p>{description}</p>{children && <div className="system-state-actions">{children}</div>}</div>
    </article>
  );
}

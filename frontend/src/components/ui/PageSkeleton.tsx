type PageSkeletonProps = { variant: "settings" | "profile" };

function SkeletonLines() {
  return <div className="skeleton-lines"><span className="skeleton-block skeleton-line" /><span className="skeleton-block skeleton-line skeleton-line--short" /></div>;
}

function SkeletonField() {
  return <div className="skeleton-field"><span className="skeleton-block skeleton-label" /><span className="skeleton-block skeleton-input" /></div>;
}

function SkeletonOptions({ count, className = "skeleton-option-row" }: { count: number; className?: string }) {
  return <div className={className}>{Array.from({ length: count }, (_, index) => <span className="skeleton-block skeleton-option" key={index} />)}</div>;
}

export function ProfileIdentitySkeleton() {
  return <div className="profile-identity-skeleton" aria-busy="true">
    <span className="skeleton-status" role="status">Завантажуємо профіль…</span>
    <div className="skeleton-identity" aria-hidden="true"><span className="skeleton-block skeleton-avatar" /><SkeletonLines /></div>
  </div>;
}

/** Mirrors the loaded page block for block (header, cards, aside), so nothing jumps when data arrives. */
function SettingsSkeleton() {
  return <div className="settings-layout" aria-hidden="true">
    <div className="skeleton-main">
      <section className="secondary-card skeleton-card">
        <span className="skeleton-block skeleton-heading" />
        <div className="settings-choice-grid">{[0, 1, 2, 3, 4, 5, 6, 7].map((index) => <span className="skeleton-block skeleton-appliance" key={index} />)}</div>
        <div className="settings-form-grid"><SkeletonField /><SkeletonField /></div>
        <div className="skeleton-field"><span className="skeleton-block skeleton-label" /><SkeletonOptions count={5} className="skeleton-option-row skeleton-option-row--wrap" /></div>
      </section>
      <section className="secondary-card skeleton-card">
        <span className="skeleton-block skeleton-heading" />
        <span className="skeleton-block skeleton-line skeleton-line--short" />
        <span className="skeleton-block skeleton-input" />
      </section>
      <section className="secondary-card skeleton-card">
        <span className="skeleton-block skeleton-heading" />
        <div className="skeleton-chip-row">{[0, 1, 2, 3, 4, 5].map((index) => <span className="skeleton-block skeleton-chip" key={index} />)}</div>
        <SkeletonField />
        <span className="skeleton-block skeleton-note" />
      </section>
    </div>
    <aside className="settings-aside">
      <section className="secondary-card skeleton-card"><span className="skeleton-block skeleton-heading" /><span className="skeleton-block skeleton-line skeleton-line--short" /><span className="skeleton-block skeleton-input" /></section>
      <section className="secondary-card skeleton-card"><span className="skeleton-block skeleton-heading" /><SkeletonLines /><span className="skeleton-block skeleton-input" /></section>
      <section className="settings-save-card skeleton-card"><span className="skeleton-block skeleton-line skeleton-line--short skeleton-centered" /><span className="skeleton-block skeleton-input" /><span className="skeleton-block skeleton-input skeleton-input--quiet" /></section>
    </aside>
  </div>;
}

function ProfileSkeleton() {
  return <>
    <div className="skeleton-identity skeleton-profile-preview" aria-hidden="true"><span className="skeleton-block skeleton-avatar" /><SkeletonLines /></div>
    <section className="secondary-card skeleton-card profile-presets" aria-hidden="true">
      <span className="skeleton-block skeleton-heading" />
      <SkeletonLines />
      <div className="profile-presets-options"><span className="skeleton-block skeleton-preset" /><span className="skeleton-block skeleton-preset" /></div>
    </section>
    <div className="profile-layout" aria-hidden="true">
      <section className="secondary-card skeleton-card">
        <SkeletonField />
        <div className="skeleton-field"><span className="skeleton-block skeleton-label" /><SkeletonOptions count={3} /></div>
        <div className="profile-two-columns"><SkeletonField /><SkeletonField /></div>
        <div className="skeleton-field"><span className="skeleton-block skeleton-label" /><div className="activity-options">{[0, 1, 2, 3, 4].map((index) => <span className="skeleton-block skeleton-activity" key={index} />)}</div></div>
      </section>
      <span className="skeleton-block skeleton-note" />
    </div>
  </>;
}

export default function PageSkeleton({ variant }: PageSkeletonProps) {
  const profile = variant === "profile";
  return <main className={`secondary-page ${profile ? "profile-page" : "settings-page"} page-skeleton`} id="top" aria-busy="true">
    <span className="skeleton-status" role="status">{profile ? "Завантажуємо профіль…" : "Завантажуємо налаштування…"}</span>
    {profile && <div className="skeleton-back" aria-hidden="true"><span className="skeleton-block skeleton-label" /></div>}
    <div className="secondary-heading-row">
      <h1>{profile ? "Особисті параметри" : "Налаштування"}</h1>
    </div>
    {profile ? <div className="profile-stack"><ProfileSkeleton /></div> : <SettingsSkeleton />}
  </main>;
}

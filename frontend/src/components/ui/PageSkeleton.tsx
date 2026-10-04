type PageSkeletonProps = { variant: "settings" | "profile" };

function SkeletonLines() {
  return <div className="skeleton-lines"><span className="skeleton-block skeleton-line" /><span className="skeleton-block skeleton-line skeleton-line--short" /></div>;
}

function SkeletonField() {
  return <div className="skeleton-field"><span className="skeleton-block skeleton-label" /><span className="skeleton-block skeleton-input" /></div>;
}

export function ProfileIdentitySkeleton() {
  return <div className="profile-identity-skeleton" aria-busy="true">
    <span className="skeleton-status" role="status">Завантажуємо профіль…</span>
    <div className="skeleton-identity" aria-hidden="true"><span className="skeleton-block skeleton-avatar" /><SkeletonLines /></div>
  </div>;
}

export default function PageSkeleton({ variant }: PageSkeletonProps) {
  const profile = variant === "profile";
  return <main className={`secondary-page ${profile ? "profile-page" : "settings-page"} page-skeleton`} id="top" aria-busy="true">
    <span className="skeleton-status" role="status">{profile ? "Завантажуємо профіль…" : "Завантажуємо налаштування…"}</span>
    {profile && <div className="skeleton-back" aria-hidden="true"><span className="skeleton-block skeleton-label" /></div>}
    <div className={profile ? "profile-heading" : "settings-hero"}>
      <p className="eyebrow">{profile ? "Профіль користувача" : "Конфігурація профілю"}</p>
      <h1>{profile ? "Особисті параметри" : "Налаштування"}</h1>
      <div aria-hidden="true"><span className="skeleton-block skeleton-description" /></div>
    </div>
    {profile && <div className="skeleton-identity skeleton-profile-preview" aria-hidden="true"><span className="skeleton-block skeleton-avatar" /><SkeletonLines /></div>}
    <div className={profile ? "profile-layout" : "settings-layout"} aria-hidden="true">
      <div className="skeleton-main">
        <section className="secondary-card skeleton-card">
          <span className="skeleton-block skeleton-heading" />
          {profile ? <>
            <SkeletonField />
            <div className="skeleton-option-row">{[0, 1, 2].map((index) => <span className="skeleton-block skeleton-option" key={index} />)}</div>
            <div className="profile-two-columns"><SkeletonField /><SkeletonField /></div>
            {[0, 1, 2, 3, 4].map((index) => <span className="skeleton-block skeleton-activity" key={index} />)}
          </> : <>
            <SkeletonLines />
            <div className="settings-choice-grid">{[0, 1, 2, 3, 4, 5, 6, 7].map((index) => <span className="skeleton-block skeleton-appliance" key={index} />)}</div>
            <div className="settings-form-grid"><SkeletonField /><SkeletonField /></div>
            <span className="skeleton-block skeleton-input" />
          </>}
        </section>
        {!profile && [0, 1].map((index) => <section className="secondary-card skeleton-card" key={index}><span className="skeleton-block skeleton-heading" /><SkeletonLines /><span className="skeleton-block skeleton-activity" /></section>)}
      </div>
      <aside className={profile ? "profile-aside" : "settings-aside"}>
        {[0, 1, 2].map((index) => <section className="secondary-card skeleton-card" key={index}><span className="skeleton-block skeleton-heading" /><SkeletonLines /><SkeletonLines />{index === 0 && <span className="skeleton-block skeleton-input" />}</section>)}
      </aside>
    </div>
  </main>;
}

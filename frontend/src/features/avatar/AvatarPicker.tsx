import { useEffect, useRef, useState, type CSSProperties } from "react";
import { AppIcon } from "../../components/ui/AppIcon.js";
import { Button } from "../../components/ui/Button.js";
import { ProfileAvatar } from "../../components/ui/ProfileAvatar.js";
import MotionChoices from "../../components/ui/MotionChoices.js";
import { useAnimatedPresence } from "../../components/ui/useAnimatedPresence.js";
import { createAvatarSaveQueue, type AvatarSelectionState } from "./avatarSaveQueue.js";
import { avatars, randomAvatar, type AvatarId } from "./avatars.js";

export default function AvatarPicker({ avatarId, displayName, userId, onSave }: { avatarId: AvatarId; displayName: string; userId: string; onSave: (id: AvatarId) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<AvatarSelectionState>({ selected: avatarId, saving: false, error: "" });
  const cardRef = useRef<HTMLElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const activeRef = useRef(true);
  const saveRef = useRef(onSave);
  saveRef.current = onSave;
  const queueRef = useRef<ReturnType<typeof createAvatarSaveQueue> | null>(null);
  if (!queueRef.current) queueRef.current = createAvatarSaveQueue(avatarId, (id) => saveRef.current(id), (next) => { if (activeRef.current) setState(next); });
  const queue = queueRef.current;
  useEffect(() => { queue.sync(avatarId); }, [avatarId, queue]);
  useEffect(() => { activeRef.current = true; return () => { activeRef.current = false; }; }, []);
  const panel = useAnimatedPresence<HTMLDivElement>(open, "popover");
  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => { if (event.target instanceof Node && !cardRef.current?.contains(event.target)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); triggerRef.current?.focus(); } };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", closeOutside); document.removeEventListener("keydown", escape); };
  }, [open]);
  const { selected, saving, error } = state;
  const selectedAvatar = avatars.find((avatar) => avatar.id === selected)!;

  return (
    <section ref={cardRef} className="account-profile-card" aria-label="Ваш профіль" style={{ "--avatar-tint": selectedAvatar.background } as CSSProperties}>
      <div className="account-profile-summary">
        <button ref={triggerRef} className="account-avatar-trigger" type="button" aria-label="Змінити іконку профілю" aria-expanded={open} aria-controls="account-avatar-options" onClick={() => setOpen((current) => !current)}><ProfileAvatar id={selected} size={64} /><span className="account-avatar-edit"><AppIcon name="settings" size={12} /></span></button>
        <div className="account-profile-identity"><h2>{displayName}</h2><p><span>ID</span> <code>{userId}</code></p></div>
        <span className="account-profile-status" role="status">{saving ? "Зберігаємо…" : ""}</span>
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
      {panel.present && <div ref={panel.panelRef} id="account-avatar-options" className="account-avatar-popover" data-closing={panel.closing || undefined} aria-hidden={!open}>
        <fieldset className="avatar-options" disabled={!open} aria-busy={saving}>
          <legend>Оберіть свого персонажа <span>Колекція Cooksi · 12</span></legend>
          <MotionChoices className="avatar-grid" value={selected}>
            {avatars.map((avatar) => <button key={avatar.id} className={`avatar-option${selected === avatar.id ? " is-selected" : ""}`} type="button" aria-label={avatar.name} aria-pressed={selected === avatar.id} onClick={() => queue.choose(avatar.id)}><ProfileAvatar id={avatar.id} size={56} /><span>{avatar.name}</span></button>)}
          </MotionChoices>
        </fieldset>
        <div className="avatar-actions"><Button variant="secondary" disabled={!open} onClick={() => queue.choose(randomAvatar(selected))}><AppIcon name="refresh" />Випадкова іконка</Button></div>
      </div>}
    </section>
  );
}

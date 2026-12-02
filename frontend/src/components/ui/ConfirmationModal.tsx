import type { ReactNode } from "react";

import { Button, type ButtonVariant } from "./Button.js";
import { useFocusTrap } from "./useFocusTrap.js";
import { useAnimatedPresence } from "./useAnimatedPresence.js";

type ConfirmationModalProps = {
  open?: boolean;
  titleId: string;
  icon: ReactNode;
  title: ReactNode;
  description: ReactNode;
  confirmLabel: ReactNode;
  cancelLabel?: ReactNode;
  confirmVariant?: ButtonVariant;
  confirmClassName?: string;
  onCancel: () => void;
  onConfirm: () => void;
};

export default function ConfirmationModal({
  open = true,
  titleId,
  icon,
  title,
  description,
  confirmLabel,
  cancelLabel = "Скасувати",
  confirmVariant = "primary",
  confirmClassName,
  onCancel,
  onConfirm,
}: ConfirmationModalProps) {
  const presence = useAnimatedPresence<HTMLDivElement>(open, "dialog");
  const dialogRef = useFocusTrap<HTMLDivElement>(onCancel, presence.present, presence.panelRef);
  if (!presence.present) return null;

  return (
    <div ref={presence.backdropRef} className="modal-backdrop" data-closing={presence.closing || undefined} role="presentation" onClick={onCancel}>
      <div ref={dialogRef} className="confirmation-modal" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} onClick={(event) => event.stopPropagation()}>
        <span className="modal-danger-icon" aria-hidden="true">{icon}</span>
        <div className="confirmation-modal-copy"><h2 id={titleId}>{title}</h2><p>{description}</p></div>
        <div className="modal-actions">
          <Button variant="secondary" onClick={onCancel}>{cancelLabel}</Button>
          <Button variant={confirmVariant} className={confirmClassName} onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      </div>
    </div>
  );
}

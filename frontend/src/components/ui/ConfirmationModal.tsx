import type { ReactNode } from "react";

import { Button, type ButtonVariant } from "./Button.js";

type ConfirmationModalProps = {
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
  return (
    <div className="modal-backdrop" role="presentation" onClick={onCancel}>
      <div className="confirmation-modal" role="dialog" aria-modal="true" aria-labelledby={titleId} onClick={(event) => event.stopPropagation()}>
        <span className="modal-danger-icon" aria-hidden="true">{icon}</span>
        <div><h2 id={titleId}>{title}</h2><p>{description}</p></div>
        <div className="modal-actions">
          <Button variant="secondary" onClick={onCancel}>{cancelLabel}</Button>
          <Button variant={confirmVariant} className={confirmClassName} onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      </div>
    </div>
  );
}

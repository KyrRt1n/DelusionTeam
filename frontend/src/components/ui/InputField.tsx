import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from "react";

export function normalizeNumberInputText(value: string): string {
  return value.replace(/^0+(?=\d)/, "");
}

export function parseNumberInputValue(value: string): number {
  const normalizedValue = normalizeNumberInputText(value);
  return normalizedValue === "" ? Number.NaN : Number(normalizedValue);
}

export function displayNumberInputValue(value: InputHTMLAttributes<HTMLInputElement>["value"]) {
  return typeof value === "number" && !Number.isFinite(value) ? "" : value;
}

export type InputFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "className"> & {
  label: ReactNode;
  optionalLabel?: ReactNode;
  error?: string | undefined;
  errorId?: string;
  help?: ReactNode;
  containerClassName?: string;
  labelClassName?: string;
  inputClassName?: string;
};

export const InputField = forwardRef<HTMLInputElement, InputFieldProps>(function InputField(
  {
    label,
    optionalLabel,
    error,
    errorId,
    help,
    containerClassName,
    labelClassName,
    inputClassName,
    id,
    onChange,
    type,
    value,
    "aria-describedby": describedBy,
    "aria-label": accessibleLabel,
    "aria-labelledby": labelledBy,
    ...props
  },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const labelId = `${inputId}-label`;
  const messageId = error ? (errorId ?? `${inputId}-error`) : undefined;
  const helpId = help ? `${inputId}-help` : undefined;
  const descriptionIds = [describedBy, messageId, helpId].filter(Boolean).join(" ") || undefined;

  return (
    <label className={containerClassName} htmlFor={inputId}>
      <span id={labelId} className={labelClassName}>{label}{optionalLabel && <> <em>{optionalLabel}</em></>}</span>
      <input
        {...props}
        ref={ref}
        id={inputId}
        className={inputClassName}
        type={type}
        value={displayNumberInputValue(value)}
        aria-label={accessibleLabel}
        aria-labelledby={labelledBy ?? (accessibleLabel ? undefined : labelId)}
        aria-invalid={Boolean(error)}
        aria-describedby={descriptionIds}
        onChange={(event) => {
          if (type === "number") event.currentTarget.value = normalizeNumberInputText(event.currentTarget.value);
          onChange?.(event);
        }}
      />
      {error && <small className="validation-message" id={messageId} role="alert">{error}</small>}
      {help && <small className="field-help" id={helpId}>{help}</small>}
    </label>
  );
});

import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from "react";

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
    "aria-describedby": describedBy,
    ...props
  },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const messageId = error ? (errorId ?? `${inputId}-error`) : undefined;
  const helpId = help ? `${inputId}-help` : undefined;
  const descriptionIds = [describedBy, messageId, helpId].filter(Boolean).join(" ") || undefined;

  return (
    <label className={containerClassName} htmlFor={inputId}>
      <span className={labelClassName}>{label}{optionalLabel && <> <em>{optionalLabel}</em></>}</span>
      <input
        {...props}
        ref={ref}
        id={inputId}
        className={inputClassName}
        aria-invalid={Boolean(error)}
        aria-describedby={descriptionIds}
      />
      {error && <small className="validation-message" id={messageId} role="alert">{error}</small>}
      {help && <small className="field-help" id={helpId}>{help}</small>}
    </label>
  );
});

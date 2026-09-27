import { forwardRef, type ButtonHTMLAttributes } from "react";
import { Link, type LinkProps } from "react-router-dom";

export type ButtonVariant = "primary" | "secondary" | "text" | "danger";

type ActionStyleProps = {
  variant?: ButtonVariant;
  fullWidth?: boolean;
  className?: string | undefined;
};

export type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className"> & ActionStyleProps;
export type ButtonLinkProps = Omit<LinkProps, "className"> & ActionStyleProps;

function actionClassName(variant: ButtonVariant, fullWidth: boolean, className?: string) {
  return [`${variant}-button`, fullWidth ? "full-button" : "", className ?? ""].filter(Boolean).join(" ");
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", fullWidth = false, className, type = "button", ...props },
  ref,
) {
  return <button ref={ref} className={actionClassName(variant, fullWidth, className)} type={type} {...props} />;
});

export function ButtonLink({ variant = "primary", fullWidth = false, className, ...props }: ButtonLinkProps) {
  return <Link className={actionClassName(variant, fullWidth, className)} {...props} />;
}

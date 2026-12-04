import type { ButtonHTMLAttributes } from "react";

export function Button({
  variant = "dark",
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "dark" | "parchment" | "small";
}) {
  const cls = `dyg-btn${variant === "dark" ? "" : ` dyg-btn--${variant}`}${className ? ` ${className}` : ""}`;
  return <button type="button" {...rest} className={cls} />;
}

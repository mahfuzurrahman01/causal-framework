import type { CSSProperties } from "react";

type BrandLogoProps = {
  size?: number;
  className?: string;
  title?: string;
};

export function BrandLogo({
  size = 30,
  className,
  title = "Causal OS",
}: BrandLogoProps) {
  return (
    <span
      className={["brand-logo", className].filter(Boolean).join(" ")}
      style={{ "--brand-logo-size": `${size}px` } as CSSProperties}
      aria-label={title}
      role="img"
    >
      <img
        src="/causal-os-light.svg"
        alt=""
        className="brand-logo-asset brand-logo-asset-light"
        aria-hidden="true"
      />
      <img
        src="/causal-os-dark.svg"
        alt=""
        className="brand-logo-asset brand-logo-asset-dark"
        aria-hidden="true"
      />
    </span>
  );
}

import type { CSSProperties } from "react";

type Weight = "thin" | "light" | "regular" | "bold" | "fill" | "duotone";

const STROKE: Record<Weight, number> = { thin: 8, light: 12, regular: 16, bold: 24, fill: 24, duotone: 16 };

// Phosphor has no skateboard, so this mirrors its conventions (256 viewBox,
// round caps, stroke width keyed off `weight`) to sit alongside the other icons.
export function Skateboard({
  size = 24,
  weight = "regular",
  color = "currentColor",
  className,
  style,
}: {
  size?: number;
  weight?: Weight;
  color?: string;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 256 256"
      fill="none"
      stroke={color}
      strokeWidth={STROKE[weight]}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={style}
    >
      <path d="M24,100 Q32,128 60,128 H196 Q224,128 232,100" />
      <line x1="72" y1="128" x2="72" y2="148" />
      <line x1="184" y1="128" x2="184" y2="148" />
      <circle cx="72" cy="168" r="20" />
      <circle cx="184" cy="168" r="20" />
    </svg>
  );
}

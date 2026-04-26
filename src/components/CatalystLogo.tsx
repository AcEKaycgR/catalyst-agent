interface CatalystLogoProps {
  size?: number;
  className?: string;
}

export default function CatalystLogo({ size = 32, className }: CatalystLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <polygon
        points="20,2 36,11 36,29 20,38 4,29 4,11"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        style={{ color: "var(--accent)" }}
      />
      <path
        d="M22 8 L14 21 H20 L18 32 L26 19 H20 L22 8Z"
        fill="currentColor"
        style={{ color: "var(--accent)" }}
      />
    </svg>
  );
}

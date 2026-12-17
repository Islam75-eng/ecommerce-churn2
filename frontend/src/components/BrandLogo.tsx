import React from "react";

interface BrandLogoProps {
  className?: string;
}

/** Custom Quadrant Grid brand mark for RevIQ. */
export function BrandLogo({
  className = "h-10 w-10 shrink-0 rounded-xl shadow-sm",
}: BrandLogoProps) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect x="0.5" y="0.5" width="39" height="39" rx="10" fill="#0A0A0A" stroke="#262626" />
      <rect x="10" y="10" width="8.5" height="8.5" rx="2.5" fill="#FFFFFF" />
      <rect
        x="21.5"
        y="10"
        width="8.5"
        height="8.5"
        rx="2.5"
        fill="#FFFFFF"
        fillOpacity="0.35"
      />
      <rect
        x="10"
        y="21.5"
        width="8.5"
        height="8.5"
        rx="2.5"
        fill="#FFFFFF"
        fillOpacity="0.35"
      />
      <rect x="21.5" y="21.5" width="8.5" height="8.5" rx="2.5" fill="#FFFFFF" />
    </svg>
  );
}

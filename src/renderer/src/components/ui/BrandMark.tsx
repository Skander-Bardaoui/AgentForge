import type { SVGProps } from 'react';

const HEX_PATH = 'M32 5.5 L54.2 18.3 L54.2 45.7 L32 58.5 L9.8 45.7 L9.8 18.3 Z';

export function BrandMark({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <defs>
        <mask id="brand-mark-cut" maskUnits="userSpaceOnUse">
          <rect width="64" height="64" fill="white" />
          <g fill="none" stroke="black" strokeWidth={6.6} strokeMiterlimit={10}>
            <path d="M21.6 45 L32 18.5 L42.4 45" />
            <path d="M25.4 37 H38.6" />
          </g>
        </mask>
      </defs>
      <path d={HEX_PATH} fill="currentColor" mask="url(#brand-mark-cut)" />
    </svg>
  );
}

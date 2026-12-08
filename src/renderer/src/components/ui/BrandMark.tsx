import type { SVGProps } from 'react';

const ANVIL_PATH =
  'M5 27.5 L18 22.5 H56 Q58.5 22.5 58.5 25 V31.5 H44 L41.5 36 L43 41 H48 V51 H16 V41 H22 L29.5 36 L27.5 31.5 H8 Q5 31.5 5 29 Z';
const SPARK_PATH =
  'M49 5.5 L51.3 11.2 L57 13.5 L51.3 15.8 L49 21.5 L46.7 15.8 L41 13.5 L46.7 11.2 Z';

export function BrandMark({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path d={ANVIL_PATH} transform="translate(0 3.2)" fill="#0F172A" opacity={0.2} />
      <path
        d={SPARK_PATH}
        transform="translate(1.8 1.8)"
        fill="currentColor"
        opacity={0.32}
      />
      <path
        d={ANVIL_PATH}
        transform="translate(2.9 2.9)"
        fill="currentColor"
        opacity={0.32}
      />
      <path d={ANVIL_PATH} fill="currentColor" />
      <path d={SPARK_PATH} fill="currentColor" />
    </svg>
  );
}

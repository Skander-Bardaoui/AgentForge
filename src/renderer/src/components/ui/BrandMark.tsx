import brandMark from '@renderer/assets/brand-mark.png';

export function BrandMark({ className }: { className?: string }) {
  return (
    <img
      src={brandMark}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={className}
    />
  );
}

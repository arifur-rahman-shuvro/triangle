import type { SVGProps } from "react";

/**
 * ত্রিভুজ mark: a triangle whose three vertices are the three learning stages
 * (বুঝি → অনুশীলন করি → আয়ত্ত করি). The left vertex is a small hollow node (understand),
 * the right a half-filled node (practise), the apex a filled node (master).
 * Flat vector, no gradients, readable at 16px.
 */
export function LogoMark({ size = 32, ...props }: { size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label="ত্রিভুজ"
      {...props}
    >
      <path
        d="M32 8 L57 54 H7 Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinejoin="round"
        className="text-brand"
      />
      <circle cx="7" cy="54" r="6" className="fill-canvas stroke-brand" strokeWidth="4" />
      <circle cx="57" cy="54" r="6" className="fill-teal" />
      <circle cx="32" cy="8" r="6.5" className="fill-amber" />
    </svg>
  );
}

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2 font-bold text-navy" style={{ fontSize: size * 0.75 }}>
      <LogoMark size={size} />
      <span>ত্রিভুজ</span>
    </span>
  );
}

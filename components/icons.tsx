const PATHS = {
  check: "M4 10.5 8 14.5 16 5.5",
  cross: "M5 5 15 15 M15 5 5 15",
  pencil: "M12.5 4.5 15.5 7.5 7 16 3.5 16.5 4 13 Z",
  flag: "M5 17 V3.5 H14.5 L12 7 L14.5 10.5 H5",
  circle: "M10 4 a6 6 0 1 0 0.01 0",
  chevronLeft: "M12.5 4.5 7 10 12.5 15.5",
  chevronRight: "M7.5 4.5 13 10 7.5 15.5",
  home: "M3.5 9.5 10 4 16.5 9.5 M5.5 8.5 V16 H14.5 V8.5",
  folder: "M3 5.5 H8 L10 7.5 H17 V15.5 H3 Z",
  chart: "M4 16 V10 M10 16 V4 M16 16 V7.5",
  list: "M4 5.5 H16 M4 10 H16 M4 14.5 H16",
  plus: "M10 4 V16 M4 10 H16",
  minus: "M4 10 H16",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className = "size-5" }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`} aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
}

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
  sun: "M10 6.5 a3.5 3.5 0 1 0 0.01 0 M10 2.5 V3.5 M10 16.5 V17.5 M2.5 10 H3.5 M16.5 10 H17.5 M4.7 4.7 5.4 5.4 M14.6 14.6 15.3 15.3 M4.7 15.3 5.4 14.6 M14.6 5.4 15.3 4.7",
  moon: "M16 11.5 A6.5 6.5 0 1 1 8.5 4 A5.2 5.2 0 0 0 16 11.5 Z",
  search: "M8.75 3.5 a5.25 5.25 0 1 0 0.01 0 M12.5 12.5 16.5 16.5",
  bell: "M10 3.5 a4.5 4.5 0 0 0 -4.5 4.5 v3 L4 13.5 H16 L14.5 11 V8 a4.5 4.5 0 0 0 -4.5 -4.5 M8.5 16 h3",
  tasks: "M4 5.5 5.5 7 8 4 M4 13.5 5.5 15 8 12 M10.5 5.5 H16 M10.5 13.5 H16",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className = "size-5" }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`} aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
}

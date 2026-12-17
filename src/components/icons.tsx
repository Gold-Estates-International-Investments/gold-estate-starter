import type { SVGProps } from "react";

/** Line icons for the Departures design: square caps, 1.5 stroke. */
const paths = {
  spark: [
    "M12 3.5c.5 4.2 2.3 6 6.5 6.5-4.2.5-6 2.3-6.5 6.5-.5-4.2-2.3-6-6.5-6.5 4.2-.5 6-2.3 6.5-6.5Z",
    "M19 15.5c.2 1.6.9 2.3 2.5 2.5-1.6.2-2.3.9-2.5 2.5-.2-1.6-.9-2.3-2.5-2.5 1.6-.2 2.3-.9 2.5-2.5Z",
  ],
  arrow: ["M4 12h15M13 6l6 6-6 6"],
  left: ["M20 12H5M11 6l-6 6 6 6"],
  heart: ["M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.2 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10Z"],
  x: ["M6 6l12 12M18 6 6 18"],
  area: ["M4 9V4h5M20 15v5h-5M4 4l6 6M20 20l-6-6"],
  bed: ["M3 18v-7h18v7M3 15h18M3 18v2M21 18v2M7 11V7h4v4"],
  bath: ["M4 12h16v3a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-3ZM6 12V5h4M7 19l-1 2M17 19l1 2"],
  phone: [
    "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z",
  ],
  menu: ["M4 8h16M4 16h16"],
  check: ["M5 12.5l4.5 4.5L19 7"],
  lock: ["M5.5 11h13v9.5h-13z", "M8.5 11V7.5a3.5 3.5 0 0 1 7 0V11"],
} as const;

export type IconName = keyof typeof paths;

export function Icon({
  name,
  className = "",
  ...rest
}: { name: IconName } & SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`icon ${className}`.trim()} {...rest}>
      {paths[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/** Five drawn stars (the Google rating look), in the current gold; decorative. */
export function Stars({ size = 12 }: { size?: number }) {
  return (
    <svg
      className="stars"
      width={size * 5 + 8}
      height={size}
      viewBox="0 0 68 12"
      aria-hidden="true"
      focusable="false"
    >
      {[0, 14, 28, 42, 56].map((x) => (
        <path
          key={x}
          transform={`translate(${x} 0)`}
          d="M6 .6l1.6 3.6 3.9.4-2.9 2.6.8 3.9L6 9.1 2.6 11.1l.8-3.9L.5 4.6l3.9-.4z"
          fill="currentColor"
        />
      ))}
    </svg>
  );
}

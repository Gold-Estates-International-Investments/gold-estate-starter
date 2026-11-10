import { useId } from "react";

/** Small square-cornered flags for the language switcher (inline SVG, no external files). */
export type FlagCode = "nl" | "be" | "gb" | "fr" | "es" | "pl" | "de";

type Stripes = { dir: "h" | "v"; colors: string[]; weights?: number[] };

const stripes: Record<Exclude<FlagCode, "gb">, Stripes> = {
  nl: { dir: "h", colors: ["#AE1C28", "#FFFFFF", "#21468B"] },
  be: { dir: "v", colors: ["#000000", "#FDDA24", "#EF3340"] },
  fr: { dir: "v", colors: ["#0055A4", "#FFFFFF", "#EF4135"] },
  es: { dir: "h", colors: ["#AA151B", "#F1BF00", "#AA151B"], weights: [1, 2, 1] },
  pl: { dir: "h", colors: ["#FFFFFF", "#DC143C"] },
  de: { dir: "h", colors: ["#000000", "#DD0000", "#FFCE00"] },
};

function StripeFlag({ s }: { s: Stripes }) {
  const weights = s.weights ?? s.colors.map(() => 1);
  const total = weights.reduce((a, b) => a + b, 0);
  let offset = 0;
  return (
    <>
      {s.colors.map((color, i) => {
        const size = ((weights[i] ?? 1) / total) * (s.dir === "h" ? 20 : 30);
        const rect =
          s.dir === "h" ? (
            <rect key={i} x={0} y={offset} width={30} height={size} fill={color} />
          ) : (
            <rect key={i} x={offset} y={0} width={size} height={20} fill={color} />
          );
        offset += size;
        return rect;
      })}
    </>
  );
}

function UnionJack() {
  const id = useId().replace(/:/g, "");
  return (
    <svg x={-5} y={0} width={40} height={20} viewBox="0 0 60 30" preserveAspectRatio="none">
      <clipPath id={`${id}t`}>
        <path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z" />
      </clipPath>
      <path d="M0,0 v30 h60 v-30 z" fill="#012169" />
      <path d="M0,0 L60,30 M60,0 L0,30" stroke="#FFFFFF" strokeWidth={6} />
      <path
        d="M0,0 L60,30 M60,0 L0,30"
        clipPath={`url(#${id}t)`}
        stroke="#C8102E"
        strokeWidth={4}
      />
      <path d="M30,0 v30 M0,15 h60" stroke="#FFFFFF" strokeWidth={10} />
      <path d="M30,0 v30 M0,15 h60" stroke="#C8102E" strokeWidth={6} />
    </svg>
  );
}

export function Flag({ code, className = "" }: { code: FlagCode; className?: string }) {
  return (
    <svg
      className={`flag ${className}`.trim()}
      viewBox="0 0 30 20"
      width={21}
      height={14}
      aria-hidden="true"
      preserveAspectRatio="xMidYMid slice"
    >
      {code === "gb" ? <UnionJack /> : <StripeFlag s={stripes[code]} />}
    </svg>
  );
}

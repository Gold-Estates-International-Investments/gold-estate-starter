import { useEffect, useRef, useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { searchExamples, type Country, type Scope } from "@/data/gold-estates";
import { scrollToId, timeIn, useNow, useReducedMotion } from "@/hooks/use-departures";
import { searchActions, useSearch } from "@/lib/search-store";

const WORDS: Record<Country, string> = { es: "SPAIN", ae: "DUBAI" };
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const META: Record<Country, { city: string; tz: string }> = {
  es: { city: "Spain · Mediterranean", tz: "Europe/Madrid" },
  ae: { city: "Dubai · Arabian Gulf", tz: "Asia/Dubai" },
};
const HERO_IMAGES: Array<{ dest: Country; src: string; alt: string }> = [
  {
    dest: "es",
    src: "/assets/spain-cove.jpg",
    alt: "Villas with pools around a turquoise cove in Spain",
  },
  {
    dest: "ae",
    src: "https://images.unsplash.com/photo-1512453979798-5ea266f8880c?w=2000&q=80&auto=format&fit=crop",
    alt: "Dubai skyline at dusk",
  },
];

/** Split-flap board: five tiles that flip between SPAIN and DUBAI. */
function SplitFlap({ dest, reduce }: { dest: Country; reduce: boolean }) {
  const [letters, setLetters] = useState<string[]>([...WORDS.es]);
  const [flipping, setFlipping] = useState<number[]>([0, 0, 0, 0, 0]);
  const first = useRef(true);

  useEffect(() => {
    const word = WORDS[dest];
    if (first.current || reduce) {
      first.current = false;
      setLetters([...word]);
      return;
    }
    const timers: ReturnType<typeof setTimeout>[] = [];
    [...word].forEach((target, i) => {
      let n = 6 + i * 3;
      const step = () => {
        const ch = n > 0 ? LETTERS[(Math.random() * 26) | 0] : target;
        setLetters((prev) => prev.map((c, j) => (j === i ? (ch ?? c) : c)));
        setFlipping((prev) => prev.map((c, j) => (j === i ? c + 1 : c)));
        if (n-- > 0) timers.push(setTimeout(step, 70));
      };
      timers.push(setTimeout(step, i * 60));
    });
    return () => timers.forEach(clearTimeout);
  }, [dest, reduce]);

  return (
    <div className="flap" role="img" aria-label={dest === "es" ? "Spain" : "Dubai"}>
      {letters.map((ch, i) => (
        <span className="flap-cell" key={i}>
          {/* key change restarts the flip animation on every new letter */}
          <span key={flipping[i]} className={flipping[i] ? "flip" : undefined}>
            {ch}
          </span>
        </span>
      ))}
    </div>
  );
}

const scopeButtons: Array<{ value: Scope; label: string }> = [
  { value: "es", label: "Spain" },
  { value: "both", label: "Both" },
  { value: "ae", label: "Dubai" },
];

function AskBar({ reduce }: { reduce: boolean }) {
  const scope = useSearch((s) => s.scope);
  const [value, setValue] = useState("");
  const [example, setExample] = useState(0);
  const [phOut, setPhOut] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  // Rotate example placeholders while the field is idle.
  useEffect(() => {
    if (reduce) return;
    const id = setInterval(() => {
      if (document.activeElement === input.current || input.current?.value) return;
      setPhOut(true);
      setTimeout(() => {
        setExample((e) => (e + 1) % searchExamples.length);
        setPhOut(false);
      }, 380);
    }, 4200);
    return () => clearInterval(id);
  }, [reduce]);

  const submit = (text: string) => {
    searchActions.run(text);
    scrollToId("results", reduce);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit(value.trim() || searchExamples[example] || "");
  };

  const suggest = (text: string) => {
    setValue(text);
    submit(text);
  };

  return (
    <div className="hero-bottom">
      <form className="ask" role="search" autoComplete="off" onSubmit={onSubmit}>
        <div className="ask-scope" role="group" aria-label="Search in">
          {scopeButtons.map((b) => (
            <button
              key={b.value}
              type="button"
              aria-pressed={scope === b.value}
              onClick={() => searchActions.setScope(b.value)}
            >
              {b.label}
            </button>
          ))}
        </div>
        <label className="ask-field">
          <Icon name="spark" className="spark" />
          <span className="visually-hidden">Describe the property you are looking for</span>
          <input
            ref={input}
            type="text"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={searchExamples[example]}
            className={phOut ? "ph-out" : undefined}
          />
        </label>
        <button className="btn btn-ink" type="submit">
          Find it <Icon name="arrow" />
        </button>
      </form>
      <div className="ask-hint">
        <span>
          Describe it in your own words, in English, Dutch or French. We turn it into filters you
          can adjust.
        </span>
        <span>
          Try:{" "}
          <button
            type="button"
            className="sug"
            onClick={() => suggest("Penthouse in Dubai for rental income")}
          >
            Penthouse in Dubai for rental income
          </button>{" "}
          ·{" "}
          <button type="button" className="sug" onClick={() => suggest("Villa with golf nearby")}>
            Villa with golf nearby
          </button>
        </span>
      </div>
    </div>
  );
}

export function Hero() {
  const reduce = useReducedMotion();
  const scope = useSearch((s) => s.scope);
  const now = useNow(30000);
  const [shown, setShown] = useState<Country>("es");

  // A fixed destination pins the board; "Both" lets it alternate.
  useEffect(() => {
    if (scope !== "both") {
      setShown(scope);
      return;
    }
    if (reduce) return;
    const id = setInterval(() => setShown((s) => (s === "es" ? "ae" : "es")), 5200);
    return () => clearInterval(id);
  }, [scope, reduce]);

  const destButtons: Array<{ value: Scope; label: string }> = [
    { value: "es", label: "Spain" },
    { value: "ae", label: "Dubai" },
    { value: "both", label: "Both" },
  ];

  return (
    <section className="hero" aria-label="Spain and Dubai">
      <div className="hero-media">
        {HERO_IMAGES.map((img) => (
          <img
            key={img.dest}
            src={img.src}
            alt={img.alt}
            className={shown === img.dest ? "on" : undefined}
            fetchPriority={img.dest === "es" ? "high" : undefined}
          />
        ))}
      </div>
      <div className="hero-meta" aria-live="off">
        <strong>{META[shown].city}</strong>
        <span className="num">Local time {timeIn(now, META[shown].tz)}</span>
      </div>
      <div className="wrap hero-inner">
        <div className="hero-copy">
          <h1>Your next address is in</h1>
          <SplitFlap dest={shown} reduce={reduce} />
          <p className="hero-lead">
            Gold Estates sells, develops and builds homes on the Spanish coasts and guides your
            investment in Dubai. One team, two destinations.
          </p>
          <div className="dest-switch" role="group" aria-label="Choose destination">
            {destButtons.map((b) => (
              <button
                key={b.value}
                type="button"
                aria-pressed={scope === b.value}
                onClick={() => searchActions.setScope(b.value)}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>
        <AskBar reduce={reduce} />
      </div>
    </section>
  );
}

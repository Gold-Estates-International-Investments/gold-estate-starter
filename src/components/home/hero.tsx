import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import type { Country, Scope } from "@/data/gold-estates";
import { scrollToId, timeIn, useNow, useReducedMotion } from "@/hooks/use-departures";
import { useI18n } from "@/i18n";
import { searchActions, useSearch } from "@/lib/search-store";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const TZ: Record<Country, string> = { es: "Europe/Madrid", ae: "Asia/Dubai" };
const HERO_IMAGES: Array<{ dest: Country; src: string }> = [
  { dest: "es", src: "/assets/spain-cove.jpg" },
  {
    dest: "ae",
    src: "https://images.unsplash.com/photo-1512453979798-5ea266f8880c?w=2000&q=80&auto=format&fit=crop",
  },
];

/**
 * Split-flap board: one tile per letter. Both words are padded to the same length, so
 * languages with longer country names (ESPAGNE, HISZPANIA) simply get more tiles.
 */
function SplitFlap({
  words,
  dest,
  label,
  reduce,
}: {
  words: Record<Country, string>;
  dest: Country;
  label: string;
  reduce: boolean;
}) {
  const size = Math.max(words.es.length, words.ae.length);
  const pad = (w: string) => [...w.padEnd(size, " ")];
  const [letters, setLetters] = useState<string[]>(() => pad(words[dest]));
  const [flipping, setFlipping] = useState<number[]>(() => Array(size).fill(0));
  const first = useRef(true);

  useEffect(() => {
    const word = pad(words[dest]);
    if (first.current || reduce) {
      first.current = false;
      setLetters(word);
      return;
    }
    const timers: ReturnType<typeof setTimeout>[] = [];
    word.forEach((target, i) => {
      let n = 6 + i * 3;
      const step = () => {
        const ch = n > 0 ? (LETTERS[(Math.random() * 26) | 0] ?? target) : target;
        setLetters((prev) => prev.map((c, j) => (j === i ? ch : c)));
        setFlipping((prev) => prev.map((c, j) => (j === i ? c + 1 : c)));
        if (n-- > 0) timers.push(setTimeout(step, 70));
      };
      timers.push(setTimeout(step, i * 60));
    });
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dest, reduce, words.es, words.ae]);

  return (
    <div className="flap" role="img" aria-label={label} style={{ "--n": size } as CSSProperties}>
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

function AskBar({ reduce }: { reduce: boolean }) {
  const { t } = useI18n();
  const scope = useSearch((s) => s.scope);
  const [value, setValue] = useState("");
  const [example, setExample] = useState(0);
  const [phOut, setPhOut] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const examples = t.search.examples;

  // Rotate example placeholders while the field is idle.
  useEffect(() => {
    if (reduce) return;
    const id = setInterval(() => {
      if (document.activeElement === input.current || input.current?.value) return;
      setPhOut(true);
      setTimeout(() => {
        setExample((e) => (e + 1) % examples.length);
        setPhOut(false);
      }, 380);
    }, 4200);
    return () => clearInterval(id);
  }, [reduce, examples.length]);

  const submit = (text: string) => {
    searchActions.run(text);
    scrollToId("results", reduce);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit(value.trim() || examples[example] || "");
  };

  const suggest = (text: string) => {
    setValue(text);
    submit(text);
  };

  const scopeButtons: Array<{ value: Scope; label: string }> = [
    { value: "es", label: t.countries.es },
    { value: "both", label: t.hero.both },
    { value: "ae", label: t.countries.ae },
  ];

  return (
    <div className="hero-bottom">
      <form className="ask" role="search" autoComplete="off" onSubmit={onSubmit}>
        <div className="ask-scope" role="group" aria-label={t.search.searchIn}>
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
          <span className="visually-hidden">{t.search.fieldLabel}</span>
          <input
            ref={input}
            type="text"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={examples[example]}
            className={phOut ? "ph-out" : undefined}
          />
        </label>
        <button className="btn btn-ink" type="submit">
          {t.search.find} <Icon name="arrow" />
        </button>
      </form>
      <div className="ask-hint">
        <span>{t.search.hint}</span>
        <span>
          {t.search.tryLabel}{" "}
          {t.search.suggestions.map((s, i) => (
            <span key={s}>
              {i > 0 && " · "}
              <button type="button" className="sug" onClick={() => suggest(s)}>
                {s}
              </button>
            </span>
          ))}
        </span>
      </div>
    </div>
  );
}

export function Hero() {
  const { t } = useI18n();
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
    { value: "es", label: t.countries.es },
    { value: "ae", label: t.countries.ae },
    { value: "both", label: t.hero.both },
  ];
  const alt: Record<Country, string> = { es: t.hero.altEs, ae: t.hero.altAe };

  return (
    <section className="hero" aria-label={t.hero.aria}>
      <div className="hero-media">
        {HERO_IMAGES.map((img) => (
          <img
            key={img.dest}
            src={img.src}
            alt={alt[img.dest]}
            className={shown === img.dest ? "on" : undefined}
            fetchPriority={img.dest === "es" ? "high" : undefined}
          />
        ))}
      </div>
      <div className="hero-meta" aria-live="off">
        <strong>{shown === "es" ? t.hero.metaEs : t.hero.metaAe}</strong>
        <span className="num">
          {t.hero.localTime} {timeIn(now, TZ[shown])}
        </span>
      </div>
      <div className="wrap hero-inner">
        <div className="hero-copy">
          <h1>{t.hero.title}</h1>
          <SplitFlap words={t.hero.flap} dest={shown} label={t.countries[shown]} reduce={reduce} />
          <p className="hero-lead">{t.hero.lead}</p>
          <div className="dest-switch" role="group" aria-label={t.hero.chooseDestination}>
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

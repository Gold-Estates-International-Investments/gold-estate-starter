import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { board, type Country, type PropertyType, type Scope } from "@/data/gold-estates";
import type { RegionCounts } from "@/lib/listings.server";
import type { Filters } from "@/lib/property-search";
import { scrollToId, timeIn, useNow, useReducedMotion } from "@/hooks/use-departures";
import { useI18n } from "@/i18n";
import { searchActions, useSearch } from "@/lib/search-store";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const TZ: Record<Country, string> = { es: "Europe/Madrid", ae: "Asia/Dubai" };
const HERO_IMAGES: Array<{ dest: Country; src: string }> = [
  { dest: "es", src: "/assets/spain-cove.jpg" },
  { dest: "ae", src: "/assets/dubai-skyline.jpg" },
];
/** 800 and 1500 px versions of a hero photo in a modern format (public/assets/*-800.avif …). */
export const heroSrcSet = (src: string, ext: "avif" | "webp") =>
  [800, 1500].map((w) => `${src.replace(/\.jpg$/, `-${w}.${ext}`)} ${w}w`).join(", ");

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

function AskBar({ reduce, counts }: { reduce: boolean; counts: RegionCounts }) {
  const { t } = useI18n();
  const scope = useSearch((s) => s.scope);
  const [value, setValue] = useState("");
  // The text of a search restored after "back" (src/lib/search-store.ts) shows in the field.
  const storedQuery = useSearch((st) => st.query);
  useEffect(() => {
    if (storedQuery) setValue((v) => v || storedQuery);
  }, [storedQuery]);
  const [example, setExample] = useState(0);
  const [phOut, setPhOut] = useState(false);
  const [manual, setManual] = useState(false);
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
    { value: "ae", label: t.countries.ae },
    { value: "both", label: t.hero.both },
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
        <span>
          {t.search.hint}{" "}
          <button
            type="button"
            className="ask-manual-toggle"
            aria-expanded={manual}
            aria-controls="ask-manual"
            onClick={() => setManual((m) => !m)}
          >
            {manual ? t.search.manual.close : t.search.manual.open}
          </button>
        </span>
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
      {manual && (
        <FilterPanel
          counts={counts}
          onDone={() => {
            setValue("");
            scrollToId("results", reduce);
          }}
        />
      )}
    </div>
  );
}

const PRICE_STEPS = [
  250_000, 500_000, 750_000, 1_000_000, 1_500_000, 2_000_000, 3_000_000, 5_000_000,
];
/** Filters being picked in the panel (a field may be cleared again). */
type Draft = { [K in keyof Filters]?: Filters[K] | undefined } & { scope: Scope };
const TYPES: PropertyType[] = ["apartment", "penthouse", "villa"];

/** Regions per destination: from the database (most homes first), else the fixed board list. */
function regionsFor(c: Country, counts: RegionCounts): string[] {
  const fromDb = Object.entries(counts[c] ?? {})
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([r]) => r);
  return fromDb.length ? fromDb : board.filter((b) => b.c === c).map((b) => b.region);
}

/**
 * Classic search, for visitors who prefer to pick filters themselves. Deliberately quiet:
 * the AI search bar stays the main way to search. The result uses the same filter chips.
 */
function FilterPanel({ counts, onDone }: { counts: RegionCounts; onDone: () => void }) {
  const { t, formatPrice } = useI18n();
  const m = t.search.manual;
  const scope = useSearch((s) => s.scope);
  const current = useSearch((s) => s.filters);
  const [f, setF] = useState<Draft>(() => ({ ...(current ?? {}), scope }));
  const patch = (p: Partial<Draft>) => setF((old) => ({ ...old, ...p }));
  // The Spain / Dubai / Both buttons above change the country here too.
  useEffect(() => {
    setF((old) => (old.scope === scope ? old : { ...old, scope, region: undefined }));
  }, [scope]);

  const regions =
    f.scope === "both"
      ? [...regionsFor("es", counts), ...regionsFor("ae", counts)]
      : regionsFor(f.scope, counts);
  const scopes: Array<{ value: Scope; label: string }> = [
    { value: "es", label: t.countries.es },
    { value: "ae", label: t.countries.ae },
    { value: "both", label: t.hero.both },
  ];
  const num = (v: string) => (v ? Number(v) : undefined);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const clean: Filters = { scope: f.scope };
    if (f.region) clean.region = f.region;
    if (f.type) clean.type = f.type;
    if (f.beds) clean.beds = f.beds;
    if (f.max) clean.max = f.max;
    if (f.status) clean.status = f.status;
    if (f.sea) clean.sea = true;
    if (f.golf) clean.golf = true;
    if (f.yield) clean.yield = true;
    searchActions.apply(clean);
    onDone();
  };

  return (
    <form id="ask-manual" className="ask-manual" aria-label={m.title} onSubmit={submit}>
      <label>
        <span>{m.destination}</span>
        <select
          value={f.scope}
          onChange={(e) => {
            const next = e.target.value as Scope;
            patch({ scope: next, region: undefined });
            // Like the Spain / Dubai / Both buttons: the homes below change at once.
            searchActions.setScope(next);
          }}
        >
          {scopes.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>{m.region}</span>
        <select
          value={f.region ?? ""}
          onChange={(e) => patch({ region: e.target.value || undefined })}
        >
          <option value="">{m.anyRegion}</option>
          {regions.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>{m.type}</span>
        <select
          value={f.type ?? ""}
          onChange={(e) =>
            patch({ type: (e.target.value || undefined) as PropertyType | undefined })
          }
        >
          <option value="">{m.anyType}</option>
          {TYPES.map((ty) => (
            <option key={ty} value={ty}>
              {t.search.types[ty]}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>{m.beds}</span>
        <select value={f.beds ?? ""} onChange={(e) => patch({ beds: num(e.target.value) })}>
          <option value="">{m.any}</option>
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              {n}+
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>{m.maxPrice}</span>
        <select
          value={f.max ?? ""}
          onChange={(e) => patch({ max: num(e.target.value), around: undefined })}
        >
          <option value="">{m.noMax}</option>
          {PRICE_STEPS.map((p) => (
            <option key={p} value={p}>
              {formatPrice(p)}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>{m.condition}</span>
        <select
          value={f.status ?? ""}
          onChange={(e) => patch({ status: (e.target.value || undefined) as Filters["status"] })}
        >
          <option value="">{m.anyCondition}</option>
          <option value="new">{t.search.chips.newBuild}</option>
          <option value="resale">{t.search.chips.resale}</option>
        </select>
      </label>
      <fieldset>
        <legend>{m.extras}</legend>
        {(
          [
            ["sea", t.search.chips.seaViews],
            ["golf", t.search.chips.golf],
            ["yield", t.search.chips.rental],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="check">
            <input
              type="checkbox"
              checked={Boolean(f[key])}
              onChange={(e) => patch({ [key]: e.target.checked || undefined })}
            />
            {label}
          </label>
        ))}
      </fieldset>
      <div className="ask-manual-actions">
        <button type="button" className="link" onClick={() => setF({ scope: f.scope })}>
          {m.clear}
        </button>
        <button type="submit" className="btn btn-line">
          {m.show} <Icon name="arrow" />
        </button>
      </div>
    </form>
  );
}

export function Hero({ counts = { es: {}, ae: {} } }: { counts?: RegionCounts }) {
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
          <picture key={img.dest}>
            <source type="image/avif" srcSet={heroSrcSet(img.src, "avif")} sizes="100vw" />
            <source type="image/webp" srcSet={heroSrcSet(img.src, "webp")} sizes="100vw" />
            <img
              src={img.src}
              alt={alt[img.dest]}
              className={shown === img.dest ? "on" : undefined}
              fetchPriority={img.dest === "es" ? "high" : "low"}
              decoding={img.dest === "es" ? "sync" : "async"}
            />
          </picture>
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
          <div className="hero-heading">
            <h1 className="hero-kicker">{t.hero.kicker}</h1>
            <p className="hero-title">
              {t.hero.title} <span className="visually-hidden">{t.hero.titleEnd}</span>
            </p>
          </div>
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
        <AskBar reduce={reduce} counts={counts} />
      </div>
    </section>
  );
}

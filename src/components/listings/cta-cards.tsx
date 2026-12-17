/**
 * Call-to-action cards between the property cards of a result grid (Bruno, 17 Dec 2026).
 * - A visitor who just left a lead through a campaign questionnaire gets the seller GOAT
 *   assigned the lead to: photo, name, WhatsApp and a booking button (src/lib/adviser.server.ts).
 *   The browser only keeps a signed token for its own lead (localStorage, 30 days).
 * - Everyone else gets a "free selection" card (the questionnaire of that region) and a
 *   "tell us what you look for" card.
 * At most one card per six homes, in the grid like a property card: no pop-up, nothing
 * hidden, not in the structured data (ItemList holds the homes only).
 */
import { useEffect, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Icon } from "@/components/icons";
import { contact, team } from "@/data/gold-estates";
import { QUESTIONNAIRES } from "@/data/questionnaires";
import { REGIONS } from "@/lib/areas";
import { usePhone } from "@/lib/phone";
import { searchActions } from "@/lib/search-store";
import { getMyAdviser } from "@/lib/questionnaire.functions";
import type { Adviser } from "@/lib/adviser.server";
import type { Filters } from "@/lib/property-search";

const TOKEN_KEY = "ge-adviser";
const CARD_KEY = "ge-adviser-card";
/** First card after this many homes, then one per EVERY homes. */
const FIRST = 4;
const EVERY = 6;

export function rememberAdviser(token: string) {
  try {
    localStorage.setItem(TOKEN_KEY, token);
    sessionStorage.removeItem(CARD_KEY);
  } catch {
    // Private mode: the visitor just gets the general cards.
  }
}

type AdviserState = { kind: "none" } | { kind: "pending" } | { kind: "known"; adviser: Adviser };

/** The visitor's own adviser, asked again a few times while GOAT is still assigning. */
function useAdviser(): AdviserState {
  const ask = useServerFn(getMyAdviser);
  const [state, setState] = useState<AdviserState>({ kind: "none" });
  useEffect(() => {
    let token: string | null = null;
    try {
      token = localStorage.getItem(TOKEN_KEY);
      const cached = sessionStorage.getItem(CARD_KEY);
      if (token && cached) {
        setState({ kind: "known", adviser: JSON.parse(cached) as Adviser });
        return;
      }
    } catch {
      return;
    }
    if (!token) return;
    setState({ kind: "pending" });
    let stop = false;
    const waits = [0, 4000, 8000, 15000, 30000, 60000];
    const run = async (i: number) => {
      if (stop || i >= waits.length) return;
      await new Promise((r) => setTimeout(r, waits[i]));
      if (stop) return;
      const r = await ask({ data: { token: token! } }).catch(() => null);
      if (r?.status === "assigned") {
        try {
          sessionStorage.setItem(CARD_KEY, JSON.stringify(r.adviser));
        } catch {
          // Fine: asked again on the next page.
        }
        setState({ kind: "known", adviser: r.adviser });
      } else void run(i + 1);
    };
    void run(0);
    return () => {
      stop = true;
    };
  }, [ask]);
  return state;
}

const BOT = contact.botWhatsapp.replace(/\D/g, "");
const FACES = team.filter((m) => m.id !== "brunoDt" && m.id !== "brunoVdd");

function wa(digits: string, text: string) {
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

function AdviserCard({ adviser, query }: { adviser: Adviser; query: string }) {
  const phone = usePhone();
  const hello = `Hallo ${adviser.firstName}, ik deed de vragenlijst van Gold Estates${query ? ` (${query})` : ""}.`;
  const bot = BOT;
  const book = bot
    ? {
        href: wa(
          bot,
          `Hallo, ik deed de vragenlijst van Gold Estates en wil graag een gesprek plannen met ${adviser.name}.`,
        ),
        label: "Plan een gesprek",
      }
    : adviser.bookingUrl
      ? { href: adviser.bookingUrl, label: "Plan een gesprek" }
      : adviser.whatsapp
        ? {
            href: wa(adviser.whatsapp, `${hello} Wanneer kunnen we even bellen?`),
            label: "Plan een gesprek",
          }
        : { href: phone.href, label: "Bel ons" };
  return (
    <aside className="cta-card cta-adviser" aria-label={`Jouw adviseur: ${adviser.name}`}>
      <div className="cta-person">
        {adviser.photo ? (
          <img src={adviser.photo} alt="" width={88} height={88} loading="lazy" />
        ) : (
          <span className="cta-initials" aria-hidden="true">
            {adviser.name
              .split(" ")
              .map((w) => w[0])
              .slice(0, 2)
              .join("")}
          </span>
        )}
        <div>
          <p className="cta-eyebrow">Jouw adviseur</p>
          <p className="cta-name">{adviser.name}</p>
          {adviser.role && <p className="cta-role">{adviser.role}</p>}
        </div>
      </div>
      <h3>{adviser.firstName} kreeg je aanvraag en volgt je zoektocht persoonlijk op.</h3>
      <p>Zie je iets wat je aanspreekt? Stuur het meteen door, of plan een gesprek.</p>
      <div className="cta-actions">
        {adviser.whatsapp && (
          <a
            className="btn btn-gold"
            href={wa(adviser.whatsapp, hello)}
            target="_blank"
            rel="noopener"
          >
            WhatsApp {adviser.firstName}
          </a>
        )}
        <a className="btn btn-line-light" href={book.href} target="_blank" rel="noopener">
          {book.label} <Icon name="arrow" />
        </a>
      </div>
    </aside>
  );
}

function PendingCard() {
  const phone = usePhone();
  return (
    <aside className="cta-card cta-adviser" aria-live="polite">
      <span className="cta-faces" aria-hidden="true">
        {FACES.slice(0, 4).map((m) => (
          <img key={m.id} src={m.photo} alt="" width={44} height={44} loading="lazy" />
        ))}
      </span>
      <p className="cta-eyebrow">
        <span className="cta-dot" aria-hidden="true" /> Even geduld
      </p>
      <h3>We koppelen je nu aan je vaste adviseur.</h3>
      <p>Over enkele seconden zie je hier wie je opvolgt, met WhatsApp en een agenda.</p>
      <div className="cta-actions">
        <a className="btn btn-line-light" href={phone.href}>
          <Icon name="phone" /> Liever meteen bellen
        </a>
      </div>
    </aside>
  );
}

function SelectionCard({ slug, region }: { slug: string; region: string }) {
  return (
    <aside className="cta-card cta-selection">
      <p className="cta-eyebrow">Gratis en vrijblijvend</p>
      <h3>Welke nieuwbouw aan de {region} past echt bij jou?</h3>
      <p>
        Beantwoord 8 korte vragen. Je ziet meteen hoeveel woningen passen, en je adviseur stuurt je
        de selectie.
      </p>
      <ul className="cta-checks">
        <li>
          <Icon name="check" /> Duur je minder dan een minuut
        </li>
        <li>
          <Icon name="check" /> Eén vaste adviseur, antwoord binnen 1 werkdag
        </li>
      </ul>
      <div className="cta-actions">
        <a className="btn btn-ink" href={`/nl-be/vragenlijst/${slug}`}>
          Doe de check <Icon name="arrow" />
        </a>
      </div>
    </aside>
  );
}

function TalkCard({ query }: { query: string }) {
  const phone = usePhone();
  return (
    <aside className="cta-card cta-talk">
      <span className="cta-faces" aria-hidden="true">
        {FACES.slice(0, 4).map((m) => (
          <img key={m.id} src={m.photo} alt="" width={44} height={44} loading="lazy" />
        ))}
      </span>
      <h3>Twijfel je tussen een paar woningen?</h3>
      <p>
        Vertel wat je zoekt. Je adviseur zet de beste opties naast elkaar en belt je binnen 1
        werkdag.
      </p>
      <div className="cta-actions">
        <a
          className="btn btn-gold"
          href="#talk"
          onClick={() => query && searchActions.setMessage(`Ik zoek: ${query}`)}
        >
          Laat ons meezoeken <Icon name="arrow" />
        </a>
        {BOT ? (
          <a
            className="btn btn-line-light"
            href={wa(
              BOT,
              `Hallo, ik zoek een woning via gold-estates.com${query ? `: ${query}` : ""}. Kunnen we een gesprek plannen?`,
            )}
            target="_blank"
            rel="noopener"
          >
            WhatsApp ons
          </a>
        ) : (
          <a className="btn btn-line-light" href={phone.href}>
            <Icon name="phone" /> Bel ons
          </a>
        )}
      </div>
    </aside>
  );
}

/** The questionnaire for the region searched in (or the first one when no region is set). */
function questionnaireFor(filters: Filters | null) {
  const region = filters?.region;
  if (!region) return QUESTIONNAIRES[0] ?? null;
  return (
    QUESTIONNAIRES.find((q) => {
      const r = REGIONS.find((x) => x.key === q.regionKey);
      return r?.db === region || q.regionName === region;
    }) ?? null
  );
}

/**
 * Puts the cards between the homes: after the 4th, then after every 6th. Dutch pages only;
 * other languages keep their own advisor block (src/components/home/results.tsx).
 */
export function useCtaCards({
  count,
  filters,
  query,
  enabled,
}: {
  count: number;
  filters: Filters | null;
  query: string;
  enabled: boolean;
}): Array<{ at: number; node: ReactNode }> {
  const adviser = useAdviser();
  if (!enabled || count < FIRST) return [];
  const q = filters?.scope === "ae" ? null : questionnaireFor(filters);
  const general = [
    q ? (
      <SelectionCard key="cta-sel" slug={q.slug} region={q.regionName} />
    ) : (
      <TalkCard key="cta-talk" query={query} />
    ),
    <TalkCard key="cta-talk2" query={query} />,
  ];
  const own =
    adviser.kind === "known" ? (
      <AdviserCard adviser={adviser.adviser} query={query} />
    ) : adviser.kind === "pending" ? (
      <PendingCard />
    ) : null;
  const out: Array<{ at: number; node: ReactNode }> = [];
  for (let at = FIRST, i = 0; at <= count; at += EVERY, i++) {
    const node = own && i % 2 === 0 ? own : general[i % general.length]!;
    out.push({
      at,
      node: (
        <div key={`cta-${at}`} className="cta-slot">
          {node}
        </div>
      ),
    });
  }
  return out;
}

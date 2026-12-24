import { useEffect, useRef, useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import type { SocialStyle } from "@/components/pms/campaign-video";
import type { PureSeaLang } from "@/data/pure-sea";
import {
  chatUrl,
  PURE_SEA_CHAT,
  TOUR_POSTER,
  TOUR_START,
  TOUR_VIDEO,
  type Question,
} from "@/data/pure-sea-chat";
import { readConsent } from "@/lib/consent";
import { trackChat } from "@/lib/trackers";

export function WhatsappMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2.2a9.8 9.8 0 0 0-8.4 14.8L2.2 21.8l4.9-1.3A9.8 9.8 0 1 0 12 2.2Zm0 17.8a8 8 0 0 1-4.1-1.1l-.3-.2-2.9.8.8-2.8-.2-.3A8 8 0 1 1 12 20Zm4.4-6c-.2-.1-1.4-.7-1.6-.8-.2-.1-.4-.1-.6.1l-.7.9c-.1.2-.3.2-.5.1a6.6 6.6 0 0 1-3.3-2.9c-.2-.4.2-.4.6-1.3a.4.4 0 0 0 0-.4l-.7-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3c-.2.3-.9.9-.9 2.2s1 2.5 1.1 2.7c.1.2 1.9 2.9 4.6 4 1.7.7 2.4.8 3.2.7.5-.1 1.4-.6 1.6-1.2.2-.6.2-1 .1-1.1l-.5-.3Z" />
    </svg>
  );
}

/** The answers to a question: each one opens WhatsApp with its own message. */
function Answers({
  question,
  intro,
  source,
  onPick,
}: {
  question: Question;
  intro: string;
  source: string;
  onPick?: () => void;
}) {
  return (
    <div className="pz-answers">
      {question.options.map((o) => (
        <a
          key={o.label}
          href={chatUrl(`${intro} ${o.say}`)}
          target="_blank"
          rel="noopener"
          onClick={() => {
            trackChat(source);
            onPick?.();
          }}
        >
          {o.label} <Icon name="arrow" />
        </a>
      ))}
    </div>
  );
}

const ASKED = "pz-asked";
/** Seconds on the page before the card may open, and seconds away before a return counts. */
const WAIT = 25;
const AWAY = 8;

/**
 * The card that opens by itself, at most once per visit, with a question the visitor answers by
 * choosing or telling. It opens after a while, when the mouse leaves for the address bar, or when
 * the visitor comes back from another tab. Never on the first screen, over the form or before
 * the cookie choice, and on a phone not over the text of the day.
 */
export function ChatCard({ lang, style }: { lang: PureSeaLang; style: SocialStyle | undefined }) {
  const c = PURE_SEA_CHAT[lang];
  const [open, setOpen] = useState<"ask" | "back" | null>(null);
  const [text, setText] = useState("");

  useEffect(() => {
    const asked = () => {
      try {
        return !!sessionStorage.getItem(ASKED);
      } catch {
        return false;
      }
    };
    if (asked()) return;
    const form = document.getElementById("dossier");
    const day = document.getElementById("dag");
    const start = Date.now();
    let left = 0;
    let done = false;
    const over = (el: HTMLElement | null) => {
      const r = el?.getBoundingClientRect();
      return !!r && r.top < window.innerHeight && r.bottom > window.innerHeight * 0.5;
    };
    const free = () =>
      !document.hidden &&
      !!readConsent() &&
      window.scrollY > window.innerHeight * 0.7 &&
      !over(form) &&
      !(window.innerWidth <= 900 && over(day));
    const show = (which: "ask" | "back") => {
      if (done || !free()) return;
      done = true;
      try {
        sessionStorage.setItem(ASKED, "1");
      } catch {
        // Without storage the card can come back on a next visit; nothing breaks.
      }
      setOpen(which);
    };
    let back = false;
    const timer = window.setInterval(() => {
      if (done) return;
      if (back) show("back");
      else if (Date.now() - start > WAIT * 1000) show("ask");
    }, 1000);
    const onVisibility = () => {
      if (document.hidden) left = Date.now();
      else if (left && Date.now() - left > AWAY * 1000) back = true;
    };
    const onLeave = (e: MouseEvent) => {
      if (e.clientY <= 0 && Date.now() - start > AWAY * 1000) show("ask");
    };
    // The form always has the screen to itself.
    const onScroll = () => {
      if (done && over(form)) setOpen(null);
    };
    document.addEventListener("visibilitychange", onVisibility);
    document.documentElement.addEventListener("mouseleave", onLeave);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      document.documentElement.removeEventListener("mouseleave", onLeave);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const question = open === "back" ? c.back : c.ask[style ?? "default"];
  const source = open === "back" ? "return" : `card-${style ?? "default"}`;
  const tell = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    trackChat(`${source}-own`);
    window.open(chatUrl(`${c.intro} ${text.trim()}`), "_blank", "noopener");
    setOpen(null);
  };
  return (
    <div className="pz-ask-live" aria-live="polite">
      {open && (
        <section className="pz-ask" aria-label={c.from}>
          <div className="pz-ask-top">
            <WhatsappMark />
            <span>{c.from}</span>
            <button type="button" aria-label={c.close} onClick={() => setOpen(null)}>
              <Icon name="x" />
            </button>
          </div>
          <h2>{question.q}</h2>
          <Answers
            question={question}
            intro={c.intro}
            source={source}
            onPick={() => setOpen(null)}
          />
          <form onSubmit={tell}>
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={c.own}
              aria-label={c.own}
              maxLength={300}
            />
            <button type="submit" aria-label={c.send}>
              <Icon name="arrow" />
            </button>
          </form>
          <p>{c.note}</p>
        </section>
      )}
    </div>
  );
}

/**
 * Brigitte's tour, filmed in the penthouse. The title and the chapter where it starts follow the
 * style of the ad; the question under it echoes her opening line about choosing a terrace.
 */
export function BrigitteTour({
  lang,
  style,
}: {
  lang: PureSeaLang;
  style: SocialStyle | undefined;
}) {
  const c = PURE_SEA_CHAT[lang];
  const video = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(TOUR_START[style ?? "default"]);
  const [started, setStarted] = useState(false);
  const play = (i: number) => {
    const v = video.current;
    if (!v) return;
    setOn(i);
    setStarted(true);
    const at = c.tour.chapters[i]?.at ?? 0;
    v.currentTime = at;
    // Safari forgets the start when nothing is loaded yet.
    if (!v.readyState)
      v.addEventListener("loadedmetadata", () => (v.currentTime = at), { once: true });
    void v.play().catch(() => {});
  };
  const follow = () => {
    const at = (video.current?.currentTime ?? 0) + 0.3;
    if (started) setOn(c.tour.chapters.reduce((n, ch, i) => (ch.at <= at ? i : n), 0));
  };
  return (
    <section className="pz-tour">
      <div className="pz-wrap pz-tour-grid">
        <div className="pz-tour-video">
          <video
            ref={video}
            src={TOUR_VIDEO[lang]}
            poster={TOUR_POSTER}
            width={720}
            height={1280}
            preload="none"
            playsInline
            controls={started}
            onTimeUpdate={follow}
          />
          {!started && (
            <button type="button" aria-label={c.tour.play} onClick={() => play(on)}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M8 5.5v13l11-6.5z" />
              </svg>
            </button>
          )}
        </div>
        <div className="pz-tour-text">
          <h2>{c.tour.title[style ?? "default"]}</h2>
          <p>{c.tour.text}</p>
          <ol>
            {c.tour.chapters.map((ch, i) => (
              <li key={ch.label}>
                <button
                  type="button"
                  aria-current={i === on ? "step" : undefined}
                  onClick={() => play(i)}
                >
                  <span>0:{String(Math.round(ch.at)).padStart(2, "0")}</span> {ch.label}
                </button>
              </li>
            ))}
          </ol>
          <h3>{c.tour.ask.q}</h3>
          <Answers question={c.tour.ask} intro={c.intro} source="tour" />
          <p className="pz-tour-note">{c.note}</p>
        </div>
      </div>
    </section>
  );
}

/** What happens after the request, next to the form. */
export function NextSteps({ lang }: { lang: PureSeaLang }) {
  const c = PURE_SEA_CHAT[lang].next;
  return (
    <div className="pz-next">
      <h3>{c.title}</h3>
      <ol>
        {c.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
    </div>
  );
}

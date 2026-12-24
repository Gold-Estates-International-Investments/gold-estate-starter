import { useRef, useState } from "react";
import { Icon } from "@/components/icons";
import type { SocialStyle } from "@/components/pms/campaign-video";
import type { PureSeaLang } from "@/data/pure-sea";
import { openTalk, PURE_SEA_CHAT, TOUR_POSTER, TOUR_START, TOUR_VIDEO } from "@/data/pure-sea-chat";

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
          <div className="pz-answers">
            {c.tour.ask.options.map((o) => (
              <button
                key={o.label}
                type="button"
                onClick={() => openTalk({ q: c.tour.ask.q, say: o.say, source: "tour" })}
              >
                {o.label} <Icon name="arrow" />
              </button>
            ))}
          </div>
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

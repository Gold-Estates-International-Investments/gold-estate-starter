import { useEffect, useRef, useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ConsentText } from "@/components/consent-text";
import { Icon } from "@/components/icons";
import type { SocialStyle } from "@/components/pms/campaign-video";
import { PURE_SEA, PURE_SEA_FORM_CHAT, PURE_SEA_REF, type PureSeaLang } from "@/data/pure-sea";
import { chatUrl, PURE_SEA_CHAT, TALK_EVENT, type TalkStart } from "@/data/pure-sea-chat";
import { privacyPath, useI18n } from "@/i18n";
import { useBotGuard } from "@/lib/bot-guard";
import { readConsent } from "@/lib/consent";
import { behaviourFields, rememberVisitor } from "@/lib/interest";
import { leadContext } from "@/lib/lead-context";
import { sendLead as sendLeadFn } from "@/lib/lead.functions";
import { trackLeadSubmission, withStoredPhone } from "@/lib/lead-tracking";
import { CHAT_MAX_CHARS, CHAT_MAX_TURNS, type AssistantAnswer } from "@/lib/pure-sea-assistant";
import { askAssistant } from "@/lib/site-chat.functions";
import { newMetaLeadEventId, trackChat, trackGenerateLead, trackMetaLead } from "@/lib/trackers";

interface Line {
  role: "user" | "assistant";
  text: string;
  choices?: { label: string; say: string }[];
  show?: AssistantAnswer["show"];
  /** WhatsApp message of someone who wants to set a time right away. */
  book?: string;
}
const ASKED = "pz-asked";
const SAVED = "pz-talk";
/** Seconds on the page before the chat may open, and seconds away before a return counts. */
const WAIT = 25;
const AWAY = 8;

/** Session storage can be blocked; the chat then simply forgets at the next page. */
const store = {
  get(key: string) {
    try {
      return sessionStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string) {
    try {
      sessionStorage.setItem(key, value);
    } catch {
      // Nothing breaks without it.
    }
  },
};

export function ChatMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 4h16v12.5h-8.6L6.5 21v-4.5H4z" />
    </svg>
  );
}

/**
 * The chat on the page. It opens by itself once per visit with a question the visitor answers by
 * choosing or telling: after a while, when the mouse leaves for the address bar, or on return
 * from another tab. Never on the first screen, over the form or before the cookie choice, and
 * on a phone not over the text of the day. The answers come from the digital assistant
 * (src/lib/site-chat.server.ts); contact details become a lead with the whole conversation.
 */
export function PureSeaTalk({
  lang,
  style,
}: {
  lang: PureSeaLang;
  style: SocialStyle | undefined;
}) {
  const { t, locale } = useI18n();
  const copy = PURE_SEA_CHAT[lang];
  const c = copy.talk;
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [text, setText] = useState("");
  const pass = useRef<string | undefined>(undefined);
  const panel = useRef<HTMLElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const guard = useBotGuard();
  const ask = useServerFn(askAssistant);
  const talking = lines.some((l) => l.role === "user");
  const last = lines.at(-1);
  // Stays under every later answer: the more appointments book themselves, the better.
  const book = lines.find((l) => l.book)?.book;

  const first = (which: "ask" | "back"): Line => {
    const question = which === "back" ? copy.back : copy.ask[style ?? "default"];
    return { role: "assistant", text: question.q, choices: question.options };
  };

  const say = async (words: string, source: string, before: Line[] = lines) => {
    const said = words.trim().slice(0, CHAT_MAX_CHARS);
    if (!said || busy) return;
    const next: Line[] = [...before, { role: "user", text: said }];
    setLines(next);
    setText("");
    if (!before.some((l) => l.role === "user")) trackChat(source, "chat_start");
    if (next.filter((l) => l.role === "user").length > CHAT_MAX_TURNS) {
      setLines([...next, { role: "assistant", text: c.full, show: "contact" }]);
      return;
    }
    setBusy(true);
    let answer: Line = { role: "assistant", text: c.failed, show: "contact" };
    try {
      const token = pass.current ? undefined : (await guard.proof()).token;
      const result = await ask({
        data: {
          messages: next.map((l) => ({ role: l.role, text: l.text.slice(0, 1200) })),
          lang,
          style,
          token,
          pass: pass.current,
        },
      });
      if (token) guard.reset();
      if (result.ok) {
        pass.current = result.pass ?? pass.current;
        answer = {
          role: "assistant",
          text: result.answer.reply,
          choices: result.answer.choices.map((x) => ({ label: x, say: x })),
          show: result.answer.show,
        };
      } else if (result.reason === "limit") answer = { ...answer, text: c.full };
    } catch {
      // Offline or a server error: the chat offers the contact form and WhatsApp.
    }
    setLines([...next, answer]);
    setBusy(false);
  };

  // The latest version for listeners that are attached once.
  const live = useRef({ say, first, lines, talking });
  live.current = { say, first, lines, talking };

  useEffect(() => {
    try {
      const saved = JSON.parse(store.get(SAVED) ?? "null") as {
        lines: Line[];
        sent: boolean;
      } | null;
      if (saved?.lines.length) {
        // A question that was still waiting for its answer when the page closed is dropped.
        const kept = saved.lines.at(-1)?.role === "user" ? saved.lines.slice(0, -1) : saved.lines;
        setLines(kept);
        setSent(saved.sent);
      }
    } catch {
      // Unreadable: a new conversation.
    }
    const onOpen = (e: Event) => {
      const start = (e as CustomEvent<TalkStart>).detail;
      const now = live.current;
      store.set(ASKED, "1");
      setOpen(true);
      if (start.say) {
        const q: Line[] = start.q ? [{ role: "assistant", text: start.q }] : [];
        void now.say(start.say, start.source, [...(now.talking ? now.lines : []), ...q]);
      } else if (!now.lines.length) setLines([now.first("ask")]);
    };
    window.addEventListener(TALK_EVENT, onOpen);
    return () => window.removeEventListener(TALK_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (talking) store.set(SAVED, JSON.stringify({ lines, sent }));
  }, [lines, sent, talking]);

  // Opens by itself, at most once per visit.
  useEffect(() => {
    if (store.get(ASKED)) return;
    const form = document.getElementById("dossier");
    const day = document.getElementById("dag");
    const start = Date.now();
    let left = 0;
    let back = false;
    let mine = false;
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
      if (mine || store.get(ASKED) || !free()) return;
      mine = true;
      store.set(ASKED, "1");
      setLines((l) => (l.length ? l : [live.current.first(which)]));
      setOpen(true);
    };
    const timer = window.setInterval(() => {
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
    // A question that nobody answered makes room for the form; a conversation stays.
    const onScroll = () => {
      if (mine && !live.current.talking && over(form)) setOpen(false);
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
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    // On a phone the keyboard covers the page: keep the chat above it.
    const view = window.visualViewport;
    const fit = () => {
      if (!view || !panel.current) return;
      panel.current.style.setProperty("--view", `${view.height}px`);
      panel.current.style.setProperty(
        "--keys",
        `${Math.max(0, window.innerHeight - view.height - view.offsetTop)}px`,
      );
    };
    fit();
    view?.addEventListener("resize", fit);
    view?.addEventListener("scroll", fit);
    return () => {
      window.removeEventListener("keydown", onKey);
      view?.removeEventListener("resize", fit);
      view?.removeEventListener("scroll", fit);
    };
  }, [open]);

  // The newest line in view: its start, so a long answer is read from the top.
  useEffect(() => {
    const box = log.current;
    const line = box?.querySelector<HTMLElement>("[data-last]");
    if (box && line && talking) box.scrollTo({ top: line.offsetTop - 72, behavior: "smooth" });
  }, [lines, busy, open, talking]);

  /** The button that was used disappears: keep the focus in the chat. On a touch screen that would
   *  open the keyboard over the answer, so there it goes to the panel. */
  const stay = () => {
    const touch = window.matchMedia("(pointer: coarse)").matches;
    (touch ? panel.current : field.current)?.focus({ preventScroll: true });
  };
  const pick = (choice: { say: string }) => {
    void say(choice.say, `card-${style ?? "default"}`);
    stay();
  };
  const tell = (e: FormEvent) => {
    e.preventDefault();
    void say(text, `card-${style ?? "default"}-own`);
  };
  const mine = lines.filter((l) => l.role === "user").map((l) => l.text);
  const onSent = (name: string, wish: string) => {
    setSent(true);
    setLines((l) => [
      ...l,
      { role: "assistant", text: c.thanks(name, wish), book: c.plan.say(wish, name) },
    ]);
    stay();
  };

  if (!open) return null;
  return (
    <section
      ref={panel}
      tabIndex={-1}
      className={`pz-talk ${talking ? "is-talking" : ""}`}
      aria-label={`${c.who}, ${c.role}`}
    >
      <div className="pz-talk-top">
        <ChatMark />
        <p>
          <strong>{c.who}</strong> {c.role}
        </p>
        <button type="button" aria-label={copy.close} onClick={() => setOpen(false)}>
          <Icon name="x" />
        </button>
      </div>
      <div className="pz-talk-log" role="log" ref={log}>
        {lines.map((l, i) => (
          <p key={i} className={`is-${l.role}`} data-last={i === lines.length - 1 || undefined}>
            {l.text}
          </p>
        ))}
        {busy && (
          <p className="is-assistant is-busy" role="status" aria-label={c.thinking}>
            <i />
            <i />
            <i />
          </p>
        )}
        {!busy && last?.role === "assistant" && (
          <>
            {!!last.choices?.length && !(last.show === "contact" && !sent) && (
              <div className="pz-answers">
                {last.choices.map((o) => (
                  <button key={o.label} type="button" onClick={() => pick(o)}>
                    {o.label}
                  </button>
                ))}
              </div>
            )}
            {last.show === "dossier" && (
              <a className="btn btn-ink" href={PURE_SEA[lang].pdf} target="_blank" rel="noopener">
                {c.dossier} <Icon name="arrow" />
              </a>
            )}
            {book && (
              <a
                className="btn btn-gold"
                href={chatUrl(`${copy.intro} ${book}`)}
                target="_blank"
                rel="noopener"
                onClick={() => trackChat("chat-book")}
              >
                {c.plan.book} <Icon name="arrow" />
              </a>
            )}
            {last.show === "contact" && !sent && (
              <Contact lang={lang} style={style} lines={lines} onSent={onSent} />
            )}
          </>
        )}
      </div>
      <form className="pz-talk-write" onSubmit={tell}>
        <input
          ref={field}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={c.placeholder}
          aria-label={c.placeholder}
          maxLength={CHAT_MAX_CHARS}
          enterKeyHint="send"
          autoComplete="off"
        />
        <button type="submit" aria-label={c.send} disabled={busy || !text.trim()}>
          <Icon name="arrow" />
        </button>
        {guard.widget}
      </form>
      <p className="pz-talk-foot">
        {c.note}{" "}
        <a href={privacyPath(locale.code)} target="_blank" rel="noopener">
          {c.privacy}
        </a>
        {" · "}
        <a
          href={chatUrl([copy.intro, ...mine.slice(-2)].join(" "))}
          target="_blank"
          rel="noopener"
          onClick={() => trackChat("chat")}
        >
          {c.whatsapp}
        </a>
      </p>
    </section>
  );
}

interface Plan {
  kind?: "video" | "visit";
  day: string;
  part?: "morning" | "afternoon" | "evening";
}

/** "Bezichtiging ter plaatse, vrijdag 2 januari, namiddag"; "" without a preference. */
function planText(plan: Plan, lang: PureSeaLang): string {
  const c = PURE_SEA_CHAT[lang].talk.plan;
  return [
    plan.kind && c.kinds[plan.kind],
    plan.day &&
      new Date(`${plan.day}T12:00:00`).toLocaleDateString(lang === "nl" ? "nl-BE" : "en-GB", {
        weekday: "long",
        day: "numeric",
        month: "long",
      }),
    plan.part && c.parts[plan.part].toLowerCase(),
  ]
    .filter(Boolean)
    .join(", ");
}

/**
 * In the chat: first the preferred appointment, then the contact details. Together with the
 * conversation they become a lead for HighLevel and GOAT. GOAT has no way to read or book its
 * calendar from here (docs/goat-booking-api.md), so this never promises a time.
 */
function Contact({
  lang,
  style,
  lines,
  onSent,
}: {
  lang: PureSeaLang;
  style: SocialStyle | undefined;
  lines: Line[];
  /** With the preferred appointment in the visitor's language, or "". */
  onSent: (firstName: string, wish: string) => void;
}) {
  const { t, locale } = useI18n();
  const c = PURE_SEA_CHAT[lang].talk;
  const [plan, setPlan] = useState<Plan>({ day: "" });
  const [planned, setPlanned] = useState(false);
  const [bad, setBad] = useState("");
  const [status, setStatus] = useState("");
  const [sending, setSending] = useState(false);
  const sendLead = useServerFn(sendLeadFn);
  const guard = useBotGuard();

  /** For our own team, in Dutch; the end of a long conversation matters most. */
  const summary = () => {
    const head = [
      `PURE SEA-LEAD via de chat: Penthouse 3.07, Villajoyosa (${PURE_SEA.nl.price})`,
      `Taal van de lead: ${lang === "nl" ? "Nederlands" : "Engels"}`,
      ...(planText(plan, "nl")
        ? [`Voorkeur afspraak: ${planText(plan, "nl")} (nog te bevestigen)`]
        : []),
      "Kreeg na het versturen de knop om meteen te boeken via WhatsApp: kijk eerst in GOAT of er al een afspraak staat.",
      ...(style ? [`Stijl van de advertentie: ${style}`] : []),
      "",
      "Gesprek met de digitale assistent:",
    ].join("\n");
    const talk = lines.map((l) => `${l.role === "user" ? "Klant" : "Assistent"}: ${l.text}`);
    return `${head}\n${talk.join("\n").slice(-4000)}`;
  };

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (sending) return;
    const form = e.currentTarget;
    const data = new FormData(form);
    const v = (n: string) => String(data.get(n) ?? "").trim();
    const wrong: [string, string] | null = !v("first")
      ? ["first", t.talk.errFirstName]
      : !v("last")
        ? ["last", t.talk.errLastName]
        : !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v("email"))
          ? ["email", t.talk.errEmail]
          : (v("phone").match(/[0-9]/g) ?? []).length < 8
            ? ["phone", t.talk.errPhone]
            : !data.get("consent")
              ? ["consent", t.talk.errConsent]
              : null;
    setBad(wrong?.[0] ?? "");
    setStatus(wrong?.[1] ?? "");
    if (wrong) {
      form.querySelector<HTMLInputElement>(`input[name=${wrong[0]}]`)?.focus();
      return;
    }
    setSending(true);
    const lead = {
      name: `${v("first")} ${v("last")}`,
      firstName: v("first"),
      lastName: v("last"),
      email: v("email"),
      phone: v("phone"),
      interest: "es" as const,
      message: summary(),
      language: locale.code,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      website: v("website"),
    };
    const context = leadContext();
    // The board's automatic airport says nothing about this visitor; only a chosen one goes along.
    const { airport, ...behaviour } = behaviourFields();
    const eventId = newMetaLeadEventId();
    try {
      const result = (await sendLead({
        data: {
          ...lead,
          ...(await guard.proof()),
          form: PURE_SEA_FORM_CHAT,
          ...context,
          ...(eventId
            ? {
                meta: {
                  ...("meta" in context && context.meta ? context.meta : {}),
                  event_id: eventId,
                },
              }
            : {}),
          ...behaviour,
          ...(airport?.chosen ? { airport } : {}),
          property: { title: "Pure Sea Penthouse 3.07, Villajoyosa", ref: PURE_SEA_REF },
        },
      })) as { ok: boolean; visitor?: string; metaExternalId?: string };
      if (!result.ok) throw new Error("not stored");
      rememberVisitor(result.visitor);
      const stored = withStoredPhone(lead, result);
      trackLeadSubmission(stored, PURE_SEA_FORM_CHAT);
      trackGenerateLead({ form: PURE_SEA_FORM_CHAT, language: locale.code });
      // An ordinary Lead: the chat does not ask for the budget, so nobody is "qualified" here.
      trackMetaLead({
        form: PURE_SEA_FORM_CHAT,
        region: "Pure Sea Villajoyosa",
        eventId,
        user: {
          email: stored.email,
          phone: stored.phone,
          firstName: stored.firstName,
          lastName: stored.lastName,
          externalId: result.metaExternalId,
        },
      });
      onSent(lead.firstName, planText(plan, lang));
    } catch {
      setStatus(c.notSent);
      setSending(false);
      guard.reset();
    }
  };

  const field = (name: string, label: string, type: string, auto: string) => (
    <label>
      <span>{label}</span>
      <input name={name} type={type} autoComplete={auto} aria-invalid={bad === name} />
    </label>
  );
  const p = c.plan;
  const choose = <K extends "kind" | "part">(
    name: K,
    label: string,
    all: Record<string, string>,
  ) => (
    <fieldset>
      <legend>{label}</legend>
      {Object.entries(all).map(([key, text]) => (
        <button
          key={key}
          type="button"
          aria-pressed={plan[name] === key}
          onClick={() =>
            setPlan((was) => ({ ...was, [name]: was[name] === key ? undefined : key }))
          }
        >
          {text}
        </button>
      ))}
    </fieldset>
  );
  if (!planned) {
    const soonest = new Date(Date.now() + 24 * 3600_000).toLocaleDateString("sv-SE");
    return (
      <form
        className="dl-form pz-talk-contact"
        aria-label={p.title}
        onSubmit={(e) => {
          e.preventDefault();
          setPlanned(true);
        }}
      >
        {choose("kind", p.kind, p.kinds)}
        <label>
          <span>{p.day}</span>
          <input
            type="date"
            min={soonest}
            value={plan.day}
            onChange={(e) => setPlan((was) => ({ ...was, day: e.target.value }))}
          />
        </label>
        {choose("part", p.part, p.parts)}
        <button className="btn btn-gold" type="submit">
          {p.next} <Icon name="arrow" />
        </button>
        <p className="pz-note">{p.note}</p>
      </form>
    );
  }
  return (
    <form
      className="dl-form pz-talk-contact"
      noValidate
      onSubmit={onSubmit}
      aria-busy={sending}
      aria-label={c.contact}
      onInput={() => bad && setBad("")}
    >
      <label className="hp-field" aria-hidden="true">
        Website
        <input name="website" type="text" tabIndex={-1} autoComplete="off" />
      </label>
      <div className="dl-pair">
        {field("first", c.first, "text", "given-name")}
        {field("last", c.last, "text", "family-name")}
      </div>
      {field("email", t.talk.email, "email", "email")}
      {field("phone", t.talk.phone, "tel", "tel")}
      <label className="dl-check">
        <input name="consent" type="checkbox" aria-invalid={bad === "consent"} /> <ConsentText />
      </label>
      {guard.widget}
      <p className="form-status" role="status">
        {status}
      </p>
      <button className="btn btn-gold" type="submit" disabled={sending}>
        {sending ? t.talk.sending : c.submit} <Icon name="arrow" />
      </button>
      <p className="pz-note">{c.contactNote}</p>
    </form>
  );
}

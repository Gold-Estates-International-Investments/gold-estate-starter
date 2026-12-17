import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { SOCIAL_STYLES, type SocialStyle } from "@/components/pms/campaign-video";
import { FOLLOWUP_MAILS } from "@/data/followup-mails";
import { contact, team } from "@/data/gold-estates";
import { QUESTIONNAIRES, Q_TYPES, type QType } from "@/data/questionnaires";
import { listingsPath, propertyPath } from "@/i18n";
import { fillMail, renderFollowupEmail } from "@/lib/followup-email";
import { FollowupTestSend } from "./followup-test-send";
import { countQuestionnaire, questionnaireMatches } from "@/lib/questionnaire.functions";

/**
 * PMS → Meta-advertenties → Nakijken → Opvolgmails (#mails): the 6 follow-up mails per social style, rendered as the
 * lead will receive them, with live homes and counts for a sample search. Review only: nothing
 * on this page sends or schedules anything (the series is built in GHL after Bruno's yes).
 */
const SITE = "https://gold-estates.com";

export function FollowupPreview({ slug }: { slug: string }) {
  const q = QUESTIONNAIRES.find((x) => x.slug === slug) ?? QUESTIONNAIRES[0]!;
  const [style, setStyle] = useState<SocialStyle>("pioneer");
  const [mi, setMi] = useState(0);
  const [town, setTown] = useState(q.towns[0]?.id ?? "");
  const [type, setType] = useState<QType | "">("apartment");
  const [beds, setBeds] = useState(2);
  const [budget, setBudget] = useState(q.budgets[1]?.id ?? "");
  const [adviser, setAdviser] = useState(team.find((t) => t.market !== "ae")?.id ?? "");
  const [name, setName] = useState("Sofie");

  const filter = useMemo(
    () => ({
      slug: q.slug,
      ...(type ? { types: [type] } : {}),
      ...(town ? { towns: [town] } : {}),
      ...(beds ? { beds } : {}),
      ...(budget ? { budget } : {}),
    }),
    [q.slug, type, town, beds, budget],
  );
  const count$ = useServerFn(countQuestionnaire);
  const homes$ = useServerFn(questionnaireMatches);
  const key = JSON.stringify(filter);
  const { data: count } = useQuery({
    queryKey: ["fu-count", key],
    queryFn: () => count$({ data: filter }),
  });
  const { data: homes } = useQuery({
    queryKey: ["fu-homes", key],
    queryFn: () => homes$({ data: filter }),
  });

  const mails = FOLLOWUP_MAILS[style];
  const mail = mails[Math.min(mi, mails.length - 1)]!;
  const townLabel = q.towns.find((t) => t.id === town)?.label ?? `Heel de ${q.regionName}`;
  const budgetLabel = q.budgets.find((b) => b.id === budget)?.label;
  const person = team.find((t) => t.id === adviser);
  const words = [
    type ? Q_TYPES[type].label.toLowerCase() : null,
    townLabel,
    beds ? `${beds} slaapkamers` : null,
  ]
    .filter(Boolean)
    .join(" ");
  const data = {
    firstName: name || "Sofie",
    adviser: {
      name: person?.name ?? "Je adviseur",
      photo: person?.photo ? SITE + person.photo : null,
    },
    region: q.regionName,
    count: count?.total ?? 0,
    search: [
      `📍 ${townLabel}`,
      type ? `🏠 ${Q_TYPES[type].label}` : "🏠 Elk type",
      beds ? `🛏️ ${beds}+ slaapkamers` : "🛏️ Elk aantal",
      ...(budgetLabel ? [`💶 ${budgetLabel}`] : []),
    ],
    homes: (homes ?? []).map((h) => ({
      title: h.title,
      town: h.town,
      price: h.price,
      beds: h.beds,
      m2: h.m2,
      img: h.img.startsWith("http") ? h.img : SITE + h.img,
      url: SITE + propertyPath("nl-be", h.id, h.slug),
    })),
    selectionUrl: `${SITE}${listingsPath("nl-be")}?${new URLSearchParams({ q: `${words} nieuwbouw`, scope: "es" })}`,
    whatsappUrl: `https://wa.me/${contact.botWhatsapp}`,
    site: SITE,
  };
  const html = renderFollowupEmail(mail, data);
  const pill = (on: boolean) =>
    `h-10 shrink-0 rounded-full border px-4 text-sm ${on ? "border-foreground bg-foreground text-background" : "bg-background"}`;
  const sel = "h-10 rounded-md border bg-background px-2 text-sm";

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold">Opvolgmails {q.regionName}</h2>
        <p className="text-sm text-muted-foreground">
          6 mails over 20 dagen per sociale stijl, in naam van de verkoper die GOAT toewijst. Stopt
          bij een geplande intake in GOAT. Woningen en aantallen zijn live voor de
          voorbeeldzoekopdracht hieronder. Concept: er wordt niets verstuurd.
        </p>
      </div>

      <div className="flex gap-2 overflow-x-auto">
        {SOCIAL_STYLES.map((s) => (
          <button key={s.key} className={pill(style === s.key)} onClick={() => setStyle(s.key)}>
            {s.nl.split(":")[0]}
          </button>
        ))}
      </div>
      <div className="flex gap-2 overflow-x-auto">
        {mails.map((m, i) => (
          <button key={i} className={pill(mi === i)} onClick={() => setMi(i)}>
            Mail {i + 1} · dag {m.day}
          </button>
        ))}
      </div>

      <details className="rounded-lg border p-3 text-sm">
        <summary className="cursor-pointer font-medium">Voorbeeldzoekopdracht en ontvanger</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="grid gap-1">
            Voornaam
            <input className={sel} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="grid gap-1">
            Verkoper
            <select className={sel} value={adviser} onChange={(e) => setAdviser(e.target.value)}>
              {team.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            Gebied
            <select className={sel} value={town} onChange={(e) => setTown(e.target.value)}>
              <option value="">Heel de {q.regionName}</option>
              {q.towns.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            Type
            <select
              className={sel}
              value={type}
              onChange={(e) => setType(e.target.value as QType | "")}
            >
              <option value="">Elk type</option>
              {(Object.keys(Q_TYPES) as QType[]).map((t) => (
                <option key={t} value={t}>
                  {Q_TYPES[t].label}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            Slaapkamers
            <select className={sel} value={beds} onChange={(e) => setBeds(Number(e.target.value))}>
              {[0, 1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  {n ? `${n}+` : "Maakt niet uit"}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            Budget
            <select className={sel} value={budget} onChange={(e) => setBudget(e.target.value)}>
              <option value="">Elk budget</option>
              {q.budgets.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </details>

      <div className="rounded-lg border bg-muted/40 p-3 text-sm">
        <div>
          <span className="text-muted-foreground">Van:</span> {data.adviser.name}
        </div>
        <div>
          <span className="text-muted-foreground">Onderwerp:</span>{" "}
          <strong>{fillMail(mail.subject, data)}</strong>
        </div>
      </div>
      <FollowupTestSend
        subject={fillMail(mail.subject, data)}
        html={html}
        label={`${SOCIAL_STYLES.find((s) => s.key === style)?.nl.split(":")[0] ?? style} mail ${mi + 1}/6 (dag ${mail.day})`}
        adviserName={data.adviser.name}
      />
      <iframe
        title="Voorbeeld van de mail"
        srcDoc={html}
        className="h-[1500px] w-full rounded-lg border bg-white"
        sandbox="allow-popups allow-popups-to-escape-sandbox"
      />
    </div>
  );
}

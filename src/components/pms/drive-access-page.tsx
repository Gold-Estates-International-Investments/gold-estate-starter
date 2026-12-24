/**
 * PMS → Drive-toegangen (Bruno, 24 Dec 2026): who can reach the files in his four Google accounts.
 * Open links, people and a log of 90 days from which everything can be put back.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Link2, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  DriveAccount,
  DriveApi,
  DriveItem,
  DriveLink,
  DriveOverview,
  DrivePart,
  DrivePerson,
  DrivePlace,
} from "@/lib/pms/drive-access";
import {
  canEdit,
  cannot,
  date,
  initials,
  itemKey,
  message,
  moment,
  num,
  personKind,
  plural,
  role,
  what,
} from "./drive-access-format";
import { DriveRemovePeople } from "./drive-remove-people";
import { PageTabs } from "./ux";

type Tab = "links" | "people" | "log";
type Reading = Record<string, { count: number; error?: string }>;

const KEY = ["pms", "drive-access"];
const DAY = 86_400_000;
const PAGE = 100;
const PEOPLE_PARTS: DrivePart[] = ["personen", "drives"];

/** Where a long read stopped, so it goes on after the page was closed. Half a day at most. */
const positionKey = (key: string) => `pms-drive-read:${key}`;
function readPosition(key: string): { run: string; next: string } | null {
  try {
    const p = JSON.parse(localStorage.getItem(positionKey(key)) ?? "null");
    return p && Date.now() - p.at < DAY / 2 ? p : null;
  } catch {
    return null;
  }
}
function savePosition(key: string, position: { run: string; next: string } | null) {
  try {
    if (position)
      localStorage.setItem(positionKey(key), JSON.stringify({ ...position, at: Date.now() }));
    else localStorage.removeItem(positionKey(key));
  } catch {
    // Private window or full storage: the read simply starts over next time.
  }
}

export function DriveAccessPage({ api }: { api: DriveApi }) {
  const client = useQueryClient();
  const q = useQuery({ queryKey: KEY, queryFn: api.overview, refetchOnWindowFocus: false });
  const [tab, setTab] = useState<Tab>("links");
  const [account, setAccount] = useState("");
  const [kept, setKept] = useState(false);
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [limit, setLimit] = useState(PAGE);
  const [reading, setReading] = useState<Reading>({});
  const [people, setPeople] = useState<Set<string>>(new Set());
  const [review, setReview] = useState<string[]>([]);
  const [busy, setBusy] = useState("");
  const [toast, setToast] = useState<{ text: string; bad?: boolean; undo?: () => void } | null>(
    null,
  );

  const reload = useCallback(() => client.invalidateQueries({ queryKey: KEY }), [client]);
  const data = q.data;

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.undo || toast.bad ? 12_000 : 5_000);
    return () => clearTimeout(t);
  }, [toast]);

  /** Reads one part of one account, page by page, until everything is in. */
  const running = useRef(new Set<string>());
  const readPart = useCallback(
    async (alias: string, part: DrivePart) => {
      const key = `${alias}:${part}`;
      if (running.current.has(key)) return;
      running.current.add(key);
      setReading((r) => ({ ...r, [key]: { count: 0 } }));
      try {
        // Links are read afresh each time: that list has to be of now.
        const saved = part === "links" ? null : readPosition(key);
        let step = saved
          ? await api.read(alias, part, saved.run, saved.next).catch(() => null)
          : null;
        // Nothing to resume, or it has expired: start over.
        step ??= await api.read(alias, part);
        for (;;) {
          const count = step.gelezen;
          setReading((r) => ({ ...r, [key]: { count } }));
          savePosition(key, step.volgende ? { run: step.run, next: step.volgende } : null);
          if (!step.volgende) break;
          step = await api.read(alias, part, step.run, step.volgende);
        }
        setReading(({ [key]: _done, ...rest }) => rest);
        await reload();
      } catch (e) {
        setReading((r) => ({ ...r, [key]: { count: r[key]?.count ?? 0, error: message(e) } }));
      } finally {
        running.current.delete(key);
      }
    },
    [api, reload],
  );
  const readParts = useCallback(
    (accounts: DriveAccount[], parts: DrivePart[]) => {
      for (const a of accounts)
        if (a.gekoppeld)
          void (async () => {
            for (const p of parts) await readPart(a.alias, p);
          })();
    },
    [readPart],
  );

  // The links are read live each time the page opens; people once a day, when that tab opens.
  const started = useRef({ links: false, people: false });
  useEffect(() => {
    if (!data) return;
    if (!started.current.links) {
      started.current.links = true;
      readParts(data.accounts, ["links"]);
    }
    if (tab === "people" && !started.current.people) {
      started.current.people = true;
      readParts(
        data.accounts.filter((a) =>
          PEOPLE_PARTS.some((p) => Date.now() - Date.parse(a.gelezen[p] ?? "1970") > DAY),
        ),
        PEOPLE_PARTS,
      );
    }
  }, [data, tab, readParts]);

  const names = useMemo(() => new Map(data?.accounts.map((a) => [a.alias, a.email]) ?? []), [data]);
  const inAccount = (x: { account: string }) => !account || x.account === account;
  const term = search.trim().toLowerCase();
  const hit = (...t: string[]) => t.join(" ").toLowerCase().includes(term);

  const openLinks = (data?.links ?? []).filter((l) => !l.bewust);
  const links = (data?.links ?? [])
    .filter((l) => l.bewust === kept && inAccount(l) && hit(l.naam, l.eigenaar))
    .sort(
      (a, b) =>
        Number(b.kan) - Number(a.kan) ||
        Number(b.gevoelig) - Number(a.gevoelig) ||
        Number(canEdit(b.rol)) - Number(canEdit(a.rol)) ||
        a.naam.localeCompare(b.naam, "nl"),
    );
  const peopleIn = (data?.personen ?? [])
    .map((p) => ({ ...p, plaatsen: p.plaatsen.filter(inAccount) }))
    .filter((p) => p.plaatsen.length);
  const shownPeople = peopleIn
    .filter((p) => hit(p.naam, p.email, ...p.plaatsen.map((x) => x.naam)))
    .sort((a, b) => b.plaatsen.length - a.plaatsen.length || a.naam.localeCompare(b.naam, "nl"));
  const log = (data?.logboek ?? []).filter((l) => inAccount(l) && hit(l.naam, l.wie));

  async function restore(ids: number[]) {
    setToast(null);
    const failed: string[] = [];
    let note = "";
    for (const [i, id] of ids.entries()) {
      setBusy(ids.length > 1 ? `Terugzetten: ${i + 1} van ${ids.length}` : "Terugzetten");
      try {
        note = (await api.restore(id)).melding || note;
      } catch (e) {
        failed.push(message(e));
      }
    }
    await reload();
    setBusy("");
    setToast(
      failed.length
        ? { text: `${num(failed.length)} niet teruggezet: ${failed[0]}`, bad: true }
        : { text: note || "Teruggezet" },
    );
  }

  /** Ten at a time: the log line is written before each change, so stopping halfway is safe. */
  async function remove(items: DriveItem[], done: string) {
    setToast(null);
    const ids: number[] = [];
    const failed: string[] = [];
    try {
      for (let i = 0; i < items.length; i += 10) {
        setBusy(items.length > 10 ? `Weghalen: ${i} van ${items.length}` : "Weghalen");
        for (const r of (await api.remove(items.slice(i, i + 10))).resultaat) {
          if (r.log_id) ids.push(r.log_id);
          if (!r.ok) failed.push(r.melding ?? "onbekende reden");
        }
      }
    } catch (e) {
      failed.push(message(e));
    }
    setPicked(new Set());
    setPeople(new Set());
    await reload();
    setBusy("");
    const undo = ids.length ? { undo: () => void restore(ids) } : {};
    setToast(
      failed.length
        ? { text: `${num(failed.length)} niet gelukt: ${failed[0]}`, bad: true, ...undo }
        : { text: done, ...undo },
    );
  }

  async function keep(link: DriveLink, open: boolean) {
    setBusy("Bewaren");
    try {
      await api.keepOpen(link.bestand_id, open ? link.rol : null);
      await reload();
      setToast({
        text: open ? "Staat nu bij Bewust open" : "Staat weer bij Nog te bekijken",
        ...(open ? { undo: () => void keep(link, false) } : {}),
      });
    } catch (e) {
      setToast({ text: message(e), bad: true });
    }
    setBusy("");
  }

  const go = (next: () => void) => {
    next();
    setPicked(new Set());
    setPeople(new Set());
    setLimit(PAGE);
  };
  const selected = links.filter((l) => l.kan && picked.has(itemKey(l)));
  const chosen = (data?.personen ?? []).filter((p) => people.has(p.sleutel));
  const reviewed = (data?.personen ?? []).filter((p) => review.includes(p.sleutel));
  const peopleReading = (data?.accounts ?? []).some(
    (a) => a.gekoppeld && PEOPLE_PARTS.some((p) => reading[`${a.alias}:${p}`] || !a.gelezen[p]),
  );
  const toggle = (old: Set<string>, key: string) => {
    const next = new Set(old);
    if (!next.delete(key)) next.add(key);
    return next;
  };
  const parts: DrivePart[] = tab === "people" ? PEOPLE_PARTS : ["links"];
  const shownAccounts = (data?.accounts ?? []).filter((a) => !account || a.alias === account);

  return (
    <div className="wrap ap-page da">
      <h1 className="ap-h1">Drive-toegangen</h1>
      <p className="ap-intro">
        Wie kan aan je bestanden, in je vier Google-accounts samen. Wat je weghaalt, kan je 90 dagen
        lang terugzetten. Alleen jij ziet deze pagina.
      </p>

      {q.isError ? (
        <div className="da-tile da-empty" role="alert">
          <p>{message(q.error)}</p>
          <button type="button" className="da-b" onClick={() => void q.refetch()}>
            Probeer opnieuw
          </button>
        </div>
      ) : !data ? (
        <p className="da-tile da-empty" role="status">
          Je toegangen worden opgehaald…
        </p>
      ) : (
        <>
          <div className="da-acc" role="group" aria-label="Kies een account">
            {data.accounts.map((a) => (
              <button
                key={a.alias}
                type="button"
                aria-pressed={account === a.alias}
                onClick={() => go(() => setAccount(account === a.alias ? "" : a.alias))}
              >
                <b>{a.email}</b>
                <span>
                  {a.gelezen.links
                    ? plural(
                        openLinks.filter((l) => l.account === a.alias).length,
                        "open link",
                        "open links",
                      )
                    : "Nog niet gelezen"}
                </span>
                <Coverage account={a} />
              </button>
            ))}
          </div>

          <PageTabs<Tab>
            label="Soort toegang"
            value={tab}
            onChange={(t) =>
              go(() => {
                setTab(t);
                setSearch("");
              })
            }
            tabs={[
              {
                key: "links",
                label: "Open links",
                count: openLinks.filter(inAccount).length,
                alert: true,
              },
              { key: "people", label: "Personen", count: peopleIn.length },
              {
                key: "log",
                label: "Logboek",
                count: data.logboek.filter((l) => l.status === "weg" && inAccount(l)).length,
              },
            ]}
          />

          <div className="da-bar">
            <input
              type="search"
              value={search}
              onChange={(e) => go(() => setSearch(e.target.value))}
              placeholder={
                tab === "links"
                  ? "Zoek een bestand"
                  : tab === "people"
                    ? "Zoek een persoon of bestand"
                    : "Zoek in het logboek"
              }
              aria-label="Zoeken"
            />
            {tab === "links" ? (
              <div className="da-seg" role="group" aria-label="Toon">
                <button type="button" aria-pressed={!kept} onClick={() => go(() => setKept(false))}>
                  Nog te bekijken
                </button>
                <button type="button" aria-pressed={kept} onClick={() => go(() => setKept(true))}>
                  Bewust open
                </button>
              </div>
            ) : null}
          </div>
          {tab !== "log" ? (
            <ReadStatus
              accounts={shownAccounts}
              parts={parts}
              reading={reading}
              onRead={() => readParts(shownAccounts, parts)}
            />
          ) : null}

          {tab === "links" ? (
            <>
              <LinkList
                rows={links.slice(0, limit)}
                names={names}
                kept={kept}
                picked={picked}
                busy={Boolean(busy)}
                empty={
                  term
                    ? "Niets gevonden voor deze zoekterm."
                    : kept
                      ? "Nog geen links die je bewust open laat."
                      : shownAccounts.some((a) => a.gekoppeld && !a.gelezen.links)
                        ? "Je open links worden gelezen…"
                        : "Alles bekeken. Hier staat geen open link meer."
                }
                onPick={(key) => {
                  setToast(null);
                  setPicked((old) => toggle(old, key));
                }}
                onKeep={(l) => void keep(l, !kept)}
                onClose={(l) => void remove([l], "Link gesloten")}
              />
              <More total={links.length} limit={limit} onMore={() => setLimit(limit + PAGE)} />
              <p className="da-note">
                Sluit je een map, dan gaat de link ook dicht voor alles wat er die link van krijgt.
                Wie met naam toegang heeft, houdt die.
              </p>
            </>
          ) : null}

          {tab === "people" ? (
            <>
              <PeopleList
                rows={shownPeople.slice(0, limit)}
                names={names}
                busy={Boolean(busy)}
                links={data.links}
                picked={people}
                onPick={(key) => {
                  setToast(null);
                  setPeople((old) => toggle(old, key));
                }}
                onReview={(p) => setReview([p.sleutel])}
                empty={
                  term
                    ? "Niemand gevonden voor deze zoekterm."
                    : shownAccounts.some(
                          (a) => a.gekoppeld && PEOPLE_PARTS.some((p) => !a.gelezen[p]),
                        )
                      ? "Wie toegang heeft, wordt gelezen. Dat kan de eerste keer enkele minuten duren."
                      : "Niemand anders heeft toegang."
                }
                onRemove={(items, done) => void remove(items, done)}
              />
              <More
                total={shownPeople.length}
                limit={limit}
                onMore={() => setLimit(limit + PAGE)}
              />
              <p className="da-note">
                Een link-icoon wil zeggen dat iedereen met die link er nog binnen kan, ook wie je
                weghaalt. Hier staan je eigen bestanden en je gedeelde drives. Wat collega’s in hun
                eigen Drive delen, is hier nog niet te zien.
              </p>
            </>
          ) : null}

          {tab === "log" ? (
            <>
              <LogList
                rows={log.slice(0, limit)}
                names={names}
                busy={Boolean(busy)}
                empty={term ? "Niets gevonden voor deze zoekterm." : "Nog niets weggehaald."}
                onRestore={(id) => void restore([id])}
              />
              <More total={log.length} limit={limit} onMore={() => setLimit(limit + PAGE)} />
              <p className="da-note">
                Na 90 dagen verdwijnt een regel uit het logboek. Terugzetten geeft precies het recht
                van vroeger, nooit meer.
              </p>
            </>
          ) : null}
        </>
      )}

      <div
        className="da-float"
        role="status"
        hidden={!busy && !toast && !selected.length && !chosen.length}
      >
        {busy ? (
          <span>{busy}…</span>
        ) : toast ? (
          <>
            <span>{toast.text}</span>
            {toast.undo ? (
              <button type="button" onClick={toast.undo}>
                Zet terug
              </button>
            ) : null}
          </>
        ) : chosen.length ? (
          <>
            <span>{plural(chosen.length, "persoon", "personen")} gekozen</span>
            <button type="button" onClick={() => setReview(chosen.map((p) => p.sleutel))}>
              Haal overal weg
            </button>
          </>
        ) : selected.length ? (
          <>
            <span>{num(selected.length)} gekozen</span>
            <button
              type="button"
              onClick={() =>
                void remove(
                  selected,
                  selected.length === 1
                    ? "Link gesloten"
                    : `${num(selected.length)} links gesloten`,
                )
              }
            >
              {selected.length === 1 ? "Sluit link" : "Sluit links"}
            </button>
          </>
        ) : null}
      </div>
      {data && reviewed.length ? (
        <DriveRemovePeople
          people={reviewed}
          all={data.personen}
          links={data.links}
          names={names}
          reading={peopleReading}
          onClose={() => setReview([])}
          onConfirm={(items) => {
            setReview([]);
            void remove(items, `Weggehaald op ${plural(items.length, "plaats", "plaatsen")}`);
          }}
        />
      ) : null}
    </div>
  );
}

function Coverage({ account }: { account: DriveAccount }) {
  if (!account.gekoppeld) return <span className="is-red">Opnieuw koppelen nodig</span>;
  // Colleagues share from their own Drive; only the company domain has those.
  if (/@gold-estates\./i.test(account.email))
    return <span className="is-part">Eigen Drives van collega’s nog niet</span>;
  return <span className="is-ok">Eigen bestanden</span>;
}

function ReadStatus({
  accounts,
  parts,
  reading,
  onRead,
}: {
  accounts: DriveAccount[];
  parts: DrivePart[];
  reading: Reading;
  onRead: () => void;
}) {
  const active = accounts.flatMap((a) =>
    parts.map((p) => reading[`${a.alias}:${p}`]).filter((r) => r && !r.error),
  );
  const errors = accounts.flatMap((a) =>
    parts.flatMap((p) => {
      const error = reading[`${a.alias}:${p}`]?.error;
      return error ? [`${a.email}: ${error}`] : [];
    }),
  );
  const times = accounts
    .filter((a) => a.gekoppeld)
    .flatMap((a) => parts.map((p) => a.gelezen[p]))
    .filter((t): t is string => Boolean(t))
    .sort();
  const count = active.reduce((n, r) => n + (r?.count ?? 0), 0);
  return (
    <div className="da-read" role="status">
      {active.length ? (
        <span>
          <RefreshCw size={15} className="is-spin" aria-hidden />
          {count ? `Live lezen: ${plural(count, "bestand", "bestanden")}` : "Live lezen"}
        </span>
      ) : (
        <>
          {times[0] ? <span>Gelezen op {moment(times[0])}</span> : <span>Nog niet gelezen</span>}
          <button type="button" onClick={onRead}>
            Lees opnieuw
          </button>
        </>
      )}
      {errors.map((e) => (
        <p key={e} className="is-red">
          Niet volledig gelezen. {e}
        </p>
      ))}
    </div>
  );
}

function More({ total, limit, onMore }: { total: number; limit: number; onMore: () => void }) {
  if (total <= limit) return null;
  return (
    <button type="button" className="da-b da-more" onClick={onMore}>
      Toon meer ({num(total - limit)})
    </button>
  );
}

function FileName({ x }: { x: { naam: string; link: string } }) {
  return (
    <a href={x.link} target="_blank" rel="noreferrer" title="Open in Drive">
      {x.naam}
    </a>
  );
}

function LinkList({
  rows,
  names,
  kept,
  picked,
  busy,
  empty,
  onPick,
  onKeep,
  onClose,
}: {
  rows: DriveLink[];
  names: Map<string, string>;
  kept: boolean;
  picked: Set<string>;
  busy: boolean;
  empty: string;
  onPick: (key: string) => void;
  onKeep: (link: DriveLink) => void;
  onClose: (link: DriveLink) => void;
}) {
  if (!rows.length) return <p className="da-tile da-empty">{empty}</p>;
  return (
    <div className="da-tile">
      {rows.map((l) => {
        const key = itemKey(l);
        return (
          <div key={key} className={`da-row${picked.has(key) ? " is-sel" : ""}`}>
            {l.kan ? (
              <input
                type="checkbox"
                checked={picked.has(key)}
                onChange={() => onPick(key)}
                aria-label={`Kies ${l.naam}`}
              />
            ) : (
              <span />
            )}
            <div>
              <FileName x={l} />
              <small>
                {what(l)}
                {l.gevoelig ? <span className="is-red"> · lijkt gevoelig</span> : null}
                {l.vindbaar ? <span className="is-red"> · vindbaar via zoeken</span> : null}
              </small>
            </div>
            <div className="da-own">
              {names.get(l.account)}
              <small>Eigenaar: {l.van_mij ? "jij" : l.eigenaar || "onbekend"}</small>
            </div>
            <div>
              <span className={`da-tag${canEdit(l.rol) ? " is-red" : ""}`}>{role(l.rol)}</span>
            </div>
            <div className="da-act">
              {l.kan ? (
                <>
                  <button
                    type="button"
                    className="da-b is-quiet"
                    disabled={busy}
                    onClick={() => onKeep(l)}
                  >
                    {kept ? "Toch bekijken" : "Laat open"}
                  </button>
                  <button type="button" className="da-b" disabled={busy} onClick={() => onClose(l)}>
                    Sluit link
                  </button>
                </>
              ) : (
                <small>Alleen de eigenaar kan dit sluiten</small>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** The open links that still let anyone into this place. */
function PlaceLinks({ place, links }: { place: DrivePlace; links: DriveLink[] }) {
  const open = links.filter((l) => place.open_links.includes(l.bestand_id));
  if (!open.length) return null;
  const here = open.length === 1 && open[0]?.bestand_id === place.bestand_id;
  return (
    <small className="da-via">
      <Link2 size={14} aria-hidden />
      {here
        ? "Staat ook open via een link"
        : open.length === 1
          ? `Ook open via de link op ${open[0]?.naam}`
          : `Ook open via ${num(open.length)} links`}
    </small>
  );
}

function PeopleList({
  rows,
  names,
  links,
  picked,
  busy,
  empty,
  onPick,
  onReview,
  onRemove,
}: {
  rows: DrivePerson[];
  names: Map<string, string>;
  links: DriveLink[];
  picked: Set<string>;
  busy: boolean;
  empty: string;
  onPick: (key: string) => void;
  onReview: (person: DrivePerson) => void;
  onRemove: (items: DriveItem[], done: string) => void;
}) {
  const [open, setOpen] = useState("");
  if (!rows.length) return <p className="da-tile da-empty">{empty}</p>;
  return (
    <div className="da-tile">
      {rows.map((p) => {
        const can = p.plaatsen.some((x) => x.kan);
        const isOpen = open === p.sleutel;
        const viaLink = p.plaatsen.some((x) => x.open_links.length);
        return (
          <div key={p.sleutel} className={`da-person${picked.has(p.sleutel) ? " is-sel" : ""}`}>
            <div className="da-person-h">
              {can ? (
                <input
                  type="checkbox"
                  checked={picked.has(p.sleutel)}
                  onChange={() => onPick(p.sleutel)}
                  aria-label={`Kies ${p.naam}`}
                />
              ) : (
                <span />
              )}
              <button
                type="button"
                className="da-open"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? "" : p.sleutel)}
              >
                <span className="da-av" aria-hidden>
                  {initials(p.naam)}
                </span>
                <span>
                  <b>{p.naam}</b>
                  {p.email && p.email !== p.naam ? <small>{p.email}</small> : null}
                </span>
                <span className="da-tags">
                  {viaLink ? (
                    <Link2 size={16} aria-label="Kan ook binnen via een open link" />
                  ) : null}
                  <span className="da-tag">
                    {personKind(p)} · {plural(p.plaatsen.length, "plaats", "plaatsen")}
                  </span>
                </span>
                <ChevronDown size={18} aria-hidden />
              </button>
              {can ? (
                <button type="button" className="da-b" disabled={busy} onClick={() => onReview(p)}>
                  Haal overal weg
                </button>
              ) : (
                <small>Niet door jou weg te halen</small>
              )}
            </div>
            {isOpen ? (
              <div className="da-sub">
                {p.plaatsen.map((x) => (
                  <div key={itemKey(x)} className="da-it">
                    <div>
                      <FileName x={x} />
                      <small>
                        {what(x)} · {role(x.rol)} · {names.get(x.account)}
                      </small>
                      <PlaceLinks place={x} links={links} />
                    </div>
                    {x.kan ? (
                      <button
                        type="button"
                        className="da-b"
                        disabled={busy}
                        onClick={() => onRemove([x], `${p.naam} is hier weg`)}
                      >
                        Haal weg
                      </button>
                    ) : (
                      <small>{cannot(x)}</small>
                    )}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function LogList({
  rows,
  names,
  busy,
  empty,
  onRestore,
}: {
  rows: DriveOverview["logboek"];
  names: Map<string, string>;
  busy: boolean;
  empty: string;
  onRestore: (id: number) => void;
}) {
  if (!rows.length) return <p className="da-tile da-empty">{empty}</p>;
  return (
    <div className="da-tile">
      {rows.map((l) => {
        const days = Math.max(0, Math.ceil((Date.parse(l.terug_tot) - Date.now()) / DAY));
        return (
          <div key={l.id} className="da-row is-log">
            <div>
              <b>{l.naam}</b>
              <small>
                {l.wie} · {role(l.rol)}
              </small>
              {l.melding ? <small className="is-red">{l.melding}</small> : null}
            </div>
            <div className="da-own">
              {names.get(l.account)}
              <small>
                {l.status === "mislukt" ? "Geprobeerd" : "Weg"} op {date(l.weg_op)}
              </small>
            </div>
            <div>
              {l.status === "terug" ? (
                <span className="da-tag is-grn">Teruggezet</span>
              ) : l.status === "mislukt" ? (
                <span className="da-tag is-red">Niet gelukt</span>
              ) : (
                <span className={`da-tag${days < 30 ? " is-red" : ""}`}>
                  nog {plural(days, "dag", "dagen")}
                </span>
              )}
            </div>
            <div className="da-act">
              {l.status !== "terug" && l.status !== "mislukt" ? (
                <button
                  type="button"
                  className="da-b"
                  disabled={busy}
                  onClick={() => onRestore(l.id)}
                >
                  Zet terug
                </button>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}

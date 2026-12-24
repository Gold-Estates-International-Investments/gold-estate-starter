/** The three lists of PMS → Drive-toegangen: open links, people and the log. */
import { ChevronDown, Link2 } from "lucide-react";
import { useState } from "react";
import type {
  DriveItem,
  DriveLink,
  DriveOverview,
  DrivePerson,
  DrivePlace,
} from "@/lib/pms/drive-access";
import {
  canEdit,
  cannot,
  date,
  initials,
  itemKey,
  num,
  personKind,
  plural,
  role,
  what,
} from "./drive-access-format";

const DAY = 86_400_000;

export function More({
  total,
  limit,
  onMore,
}: {
  total: number;
  limit: number;
  onMore: () => void;
}) {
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

export function LinkList({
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

export function PeopleList({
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

export function LogList({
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

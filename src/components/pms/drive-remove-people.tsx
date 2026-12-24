/**
 * PMS → Drive-toegangen: one overview before people lose all their access (Bruno, 24 Dec 2026).
 * Named access goes for good only when the open links on the same files are closed too, so those
 * are part of it by default. Everything lands in the log and can be put back.
 */
import { useEffect, useRef, useState } from "react";
import type { DriveItem, DriveLink, DrivePerson } from "@/lib/pms/drive-access";
import { isApp, itemKey, num, plural } from "./drive-access-format";

const domainOf = (p: DrivePerson) => p.email.split("@")[1]?.toLowerCase() ?? "";

/** What goes when these people are removed everywhere. */
export function removalPlan(chosen: DrivePerson[], all: DrivePerson[], links: DriveLink[]) {
  const places = chosen.flatMap((p) => p.plaatsen);
  const on = new Set(places.flatMap((x) => x.open_links));
  const open = links.filter((l) => on.has(l.bestand_id));
  const domains = new Set(chosen.filter((p) => p.soort !== "domain").map(domainOf));
  const picked = new Set(chosen.map((p) => p.sleutel));
  return {
    named: places.filter((x) => x.kan),
    stuck: places.filter((x) => !x.kan),
    /** Left out: links Bruno keeps open on purpose, and those only another owner can close. */
    links: open.filter((l) => l.kan && !l.bewust),
    linksLeft: open.filter((l) => !l.kan || l.bewust),
    /** "Everyone at gold-estates.be" and the like: another way in for a colleague. */
    domains: all.filter(
      (p) =>
        p.soort === "domain" &&
        !picked.has(p.sleutel) &&
        domains.has(p.sleutel.replace("domain:", "")) &&
        p.plaatsen.some((x) => x.kan),
    ),
  };
}

export function DriveRemovePeople({
  people,
  all,
  links,
  names,
  reading,
  onClose,
  onConfirm,
}: {
  people: DrivePerson[];
  all: DrivePerson[];
  links: DriveLink[];
  names: Map<string, string>;
  /** Not everything is read yet, so places can still be missing. */
  reading: boolean;
  onClose: () => void;
  onConfirm: (items: DriveItem[]) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [closeLinks, setCloseLinks] = useState(true);
  const [closeDomains, setCloseDomains] = useState(false);
  useEffect(() => {
    ref.current?.showModal();
  }, []);

  const plan = removalPlan(people, all, links);
  const domainPlaces = plan.domains.flatMap((p) => p.plaatsen.filter((x) => x.kan));
  const items = [
    ...new Map(
      [...plan.named, ...(closeLinks ? plan.links : []), ...(closeDomains ? domainPlaces : [])].map(
        (x) => [itemKey(x), x],
      ),
    ).values(),
  ];
  const one = people.length === 1;
  const left = plan.stuck.length + plan.linksLeft.length + (closeLinks ? 0 : plan.links.length);

  return (
    <dialog ref={ref} className="da-dialog" aria-labelledby="da-dialog-t" onClose={onClose}>
      <h2 id="da-dialog-t">
        {one ? `${people[0]?.naam} overal weghalen?` : `${num(people.length)} personen weghalen?`}
      </h2>
      <div className="da-dialog-b">
        <ul>
          {people.map((p) => (
            <li key={p.sleutel}>
              <span>
                <b>{p.naam}</b>
                {p.email && p.email !== p.naam ? <small>{p.email}</small> : null}
                {isApp(p) ? (
                  <small className="is-red">
                    Dit is een app, geen persoon. Die kan stoppen met werken.
                  </small>
                ) : null}
              </span>
              <span>{plural(p.plaatsen.filter((x) => x.kan).length, "plaats", "plaatsen")}</span>
            </li>
          ))}
        </ul>
        {reading ? (
          <p className="is-red">
            Je bestanden worden nog gelezen. Er kunnen nog plaatsen bijkomen: kijk straks opnieuw.
          </p>
        ) : null}
        {plan.links.length ? (
          <>
            <label className="da-check">
              <input
                type="checkbox"
                checked={closeLinks}
                onChange={(e) => setCloseLinks(e.target.checked)}
              />
              <span>
                <b>
                  Sluit ook {plural(plan.links.length, "open link", "open links")} op die bestanden
                </b>
                <small>Anders kan iedereen met zo’n link er nog in. Dit geldt voor iedereen.</small>
              </span>
            </label>
            <details>
              <summary>Welke links</summary>
              {plan.links.map((l) => (
                <div key={itemKey(l)}>
                  {l.naam} · {names.get(l.account)}
                </div>
              ))}
            </details>
          </>
        ) : null}
        {plan.domains.length ? (
          <label className="da-check">
            <input
              type="checkbox"
              checked={closeDomains}
              onChange={(e) => setCloseDomains(e.target.checked)}
            />
            <span>
              <b>Haal ook “{plan.domains.map((p) => p.naam).join("” en “")}” weg</b>
              <small>
                {plural(domainPlaces.length, "plaats", "plaatsen")}. Al je collega’s van dat domein
                verliezen die toegang dan.
              </small>
            </span>
          </label>
        ) : null}
        {left ? (
          <p>
            Blijft:{" "}
            {[
              plan.stuck.length
                ? `${plural(plan.stuck.length, "plaats", "plaatsen")} die alleen een andere eigenaar kan wijzigen`
                : "",
              plan.linksLeft.length
                ? `${plural(plan.linksLeft.length, "open link", "open links")} die je bewust open laat of die van iemand anders ${plan.linksLeft.length === 1 ? "is" : "zijn"}`
                : "",
              !closeLinks && plan.links.length
                ? `${plural(plan.links.length, "open link", "open links")} die je hierboven niet sluit`
                : "",
            ]
              .filter(Boolean)
              .join(", ")}
            .
          </p>
        ) : null}
        <p>Alles komt in het logboek. Je kan het 90 dagen lang terugzetten.</p>
      </div>
      <div className="da-dialog-f">
        <button type="button" className="da-b is-quiet" onClick={() => ref.current?.close()}>
          Annuleer
        </button>
        <button
          type="button"
          className="da-b is-primary"
          disabled={!items.length}
          onClick={() => onConfirm(items)}
        >
          Haal weg op {plural(items.length, "plaats", "plaatsen")}
        </button>
      </div>
    </dialog>
  );
}

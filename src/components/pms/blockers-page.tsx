/**
 * PMS → Wie mag blokkeren (Bruno, 29 Dec 2026): the owner decides who may block a leaving
 * colleague and put them back through Claude. A change counts from the next step on.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import type { Blocker, BlockersApi } from "@/lib/pms/blockers";
import { message } from "./drive-access-format";

const KEY = ["pms", "blockers"];

export function BlockersPage({ api }: { api: BlockersApi }) {
  const client = useQueryClient();
  const q = useQuery({ queryKey: KEY, queryFn: api.list, refetchOnWindowFocus: false });
  const [search, setSearch] = useState("");
  const [done, setDone] = useState("");

  const change = useMutation({
    mutationFn: (p: { email: string; naam: string; aan: boolean }) =>
      api.set(p.email, p.aan, p.naam),
    onMutate: () => setDone(""),
    onSuccess: (list, p) => {
      client.setQueryData(KEY, list);
      setDone(p.aan ? `${p.naam} mag nu blokkeren.` : `${p.naam} mag niet meer blokkeren.`);
    },
  });

  const people = q.data ?? [];
  const term = search.trim().toLowerCase();
  const others = people.filter(
    (p) => !p.aan && `${p.naam} ${p.email}`.toLowerCase().includes(term),
  );
  const row = (p: Blocker) => (
    <div key={p.email} className="da-row is-who">
      <div>
        <b>{p.naam}</b>
        <small>
          {p.email}
          {p.extern ? " · van buiten" : ""}
        </small>
      </div>
      <div className="da-act">
        {p.vast ? (
          <span className="da-tag">Altijd</span>
        ) : (
          <button
            type="button"
            className="da-b"
            disabled={change.isPending}
            aria-label={p.aan ? `Haal het recht weg bij ${p.naam}` : `Laat ${p.naam} toe`}
            onClick={() => change.mutate({ email: p.email, naam: p.naam, aan: !p.aan })}
          >
            {change.isPending && change.variables.email === p.email
              ? "Bezig…"
              : p.aan
                ? "Haal weg"
                : "Laat toe"}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="wrap ap-page da">
      <h1 className="ap-h1">Wie mag blokkeren</h1>
      <p className="ap-intro">
        Kies wie via Claude de toegangen van een vertrekkende collega mag stopzetten en 90 dagen lang
        terugzetten. Een wijziging werkt meteen. Een Google-account verwijderen of iemand met dit
        recht blokkeren kan alleen jij. Alleen jij ziet deze pagina.
      </p>

      {q.isError ? (
        <div className="da-tile da-empty" role="alert">
          <p>{message(q.error)}</p>
          <button type="button" className="da-b" onClick={() => void q.refetch()}>
            Probeer opnieuw
          </button>
        </div>
      ) : !q.data ? (
        <p className="da-tile da-empty" role="status">
          De lijst wordt opgehaald…
        </p>
      ) : (
        <>
          <p className="da-said" role="status">
            {change.isError ? <span className="is-red">{message(change.error)}</span> : done}
          </p>
          <h2 className="da-h2">Mag blokkeren</h2>
          <div className="da-tile">{people.filter((p) => p.aan).map(row)}</div>

          <h2 className="da-h2">Iemand toelaten</h2>
          <div className="da-bar">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Zoek een collega"
              aria-label="Zoek een collega"
            />
          </div>
          <div className="da-tile">
            {others.length ? (
              others.map(row)
            ) : (
              <p className="da-empty">Geen collega gevonden met die naam.</p>
            )}
          </div>
          <Outsider
            busy={change.isPending}
            onAdd={(naam, email) => change.mutateAsync({ naam, email, aan: true })}
          />
        </>
      )}
    </div>
  );
}

/** Someone without an account in our Google Workspace. */
function Outsider({
  busy,
  onAdd,
}: {
  busy: boolean;
  onAdd: (naam: string, email: string) => Promise<unknown>;
}) {
  const [naam, setNaam] = useState("");
  const [email, setEmail] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onAdd(naam.trim(), email.trim()).then(
      () => {
        setNaam("");
        setEmail("");
      },
      () => undefined, // The page shows the error; what was typed stays.
    );
  };
  return (
    <details className="da-out">
      <summary>Iemand zonder Gold Estates-adres toelaten</summary>
      <form className="da-bar" onSubmit={submit}>
        <input
          required
          maxLength={120}
          value={naam}
          onChange={(e) => setNaam(e.target.value)}
          placeholder="Naam"
          aria-label="Naam"
        />
        <input
          required
          type="email"
          maxLength={200}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="E-mailadres"
          aria-label="E-mailadres"
        />
        <button type="submit" className="da-b is-primary" disabled={busy}>
          Laat toe
        </button>
      </form>
    </details>
  );
}

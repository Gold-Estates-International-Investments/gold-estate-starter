/**
 * The team guide for e-mail (Bruno, 14 Dec 2026), replacing the Google Doc: four steps on the
 * signature page, with one switch for the mail program so only the steps for Gmail, Apple Mail
 * or Outlook show. Each step can be ticked off; the ticks and the chosen program are kept per
 * browser. Step 2 (the signature itself) is passed in by the page.
 */
import { Check } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

export type MailClient = "gmail" | "apple" | "outlook";

const CLIENTS: { key: MailClient; label: string }[] = [
  { key: "gmail", label: "Gmail" },
  { key: "apple", label: "Apple Mail" },
  { key: "outlook", label: "Outlook" },
];

const CLIENT_KEY = "pms.mailguide.client";
const doneKey = (who: string) => `pms.mailguide.done.${who}`;

function readStore<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function writeStore(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode: the choice is simply not remembered.
  }
}

export function MailGuide({
  who,
  email,
  signatureReady,
  signatureStep,
  onCopySignature,
}: {
  /** Whose guide this is (the e-mail local part): ticks are kept per person. */
  who: string;
  /** The .com address of this person. */
  email: string;
  /** Job title and phone are saved: step 2 counts as done. */
  signatureReady: boolean;
  signatureStep: ReactNode;
  /** Copies the saved signature; returns false when the browser refused. */
  onCopySignature: () => Promise<boolean>;
}) {
  const [client, setClient] = useState<MailClient>("gmail");
  const [done, setDone] = useState<string[]>([]);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    setClient(readStore<MailClient>(CLIENT_KEY, "gmail"));
    setDone(readStore<string[]>(doneKey(who), []));
  }, [who]);

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(null), 5000);
    return () => window.clearTimeout(t);
  }, [copied]);

  function pick(next: MailClient) {
    setClient(next);
    writeStore(CLIENT_KEY, next);
  }
  function toggle(step: string) {
    const next = done.includes(step) ? done.filter((s) => s !== step) : [...done, step];
    setDone(next);
    writeStore(doneKey(who), next);
  }

  const isDone = (step: string) => (step === "signature" ? signatureReady : done.includes(step));
  const count = ["address", "signature", "install", "check"].filter(isDone).length;
  const name = CLIENTS.find((c) => c.key === client)?.label ?? "Gmail";

  async function copy() {
    const ok = await onCopySignature();
    setCopied(
      ok
        ? `Gekopieerd. Plak de handtekening nu in ${name}.`
        : "Kopiëren lukte niet. Gebruik de knop bij stap 2 of kopieer het voorbeeld met de hand.",
    );
  }

  return (
    <div className="mg">
      <div className="mg-bar">
        <div>
          <p className="mg-bar-t">Ik mail met</p>
          <div role="tablist" aria-label="Mailprogramma" className="border">
            {CLIENTS.map((c) => (
              <button
                key={c.key}
                type="button"
                role="tab"
                aria-selected={client === c.key}
                onClick={() => pick(c.key)}
                className="px-3 py-1.5 text-sm"
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
        <p className="mg-progress" aria-live="polite">
          <strong>{count} van 4</strong> stappen klaar
        </p>
      </div>

      <ol className="mg-steps">
        <Step
          n={1}
          title="Verstuur vanaf je .com-adres"
          done={isDone("address")}
          onToggle={() => toggle("address")}
        >
          <AddressStep client={client} email={email} />
        </Step>

        <Step n={2} title="Vul je handtekening in" done={signatureReady} auto>
          <p className="mg-p">
            Eén handtekening voor het hele team, altijd van hier. Het logo en het vertrekbord staan
            op gold-estates.com: als die veranderen, verandert je handtekening mee.
          </p>
          {signatureStep}
        </Step>

        <Step
          n={3}
          title={`Zet je handtekening in ${name}`}
          done={isDone("install")}
          onToggle={() => toggle("install")}
        >
          <div className="mg-copy">
            <button type="button" className="mg-btn" onClick={() => void copy()}>
              Kopieer handtekening
            </button>
            <span className="mg-hint">
              {client === "apple"
                ? "Open deze pagina in Safari: alleen dan plakt Apple Mail de opmaak mee."
                : "Kopieert de opgeslagen versie uit stap 2."}
            </span>
          </div>
          {copied && <p className="mg-ok">{copied}</p>}
          <InstallStep client={client} />
          <p className="mg-note">
            Zie je een leeg kader in plaats van het vertrekbord? Dan blokkeert je programma externe
            afbeeldingen. Laat ze toe, of laat het Bruno weten.
          </p>
        </Step>

        <Step
          n={4}
          title="Controleer of alles werkt"
          done={isDone("check")}
          onToggle={() => toggle("check")}
        >
          <ul className="mg-list">
            <li>
              Stuur een nieuwe mail naar je eigen privéadres. De afzender is {email} en onderaan
              staat je handtekening met het vertrekbord en het logo.
            </li>
            <li>
              Vraag een collega je te mailen op je .be-adres en antwoord. Je antwoord vertrekt vanaf
              .be.
            </li>
            <li>Iets klopt niet of je adres staat niet in de lijst? Laat het Bruno weten.</li>
          </ul>
        </Step>
      </ol>
    </div>
  );
}

function Step({
  n,
  title,
  done,
  auto,
  onToggle,
  children,
}: {
  n: number;
  title: string;
  done: boolean;
  auto?: boolean;
  onToggle?: () => void;
  children: ReactNode;
}) {
  return (
    <li className={`mg-step${done ? " is-done" : ""}`}>
      <div className="mg-step-head">
        <span className="mg-num" aria-hidden="true">
          {done ? <Check size={16} strokeWidth={2.5} /> : n}
        </span>
        <h2 className="mg-step-t">
          <span className="sr-only">Stap {n}: </span>
          {title}
        </h2>
        {auto ? (
          <span className="mg-auto">
            {done ? "Klaar" : "Klaar zodra functie en gsm opgeslagen zijn"}
          </span>
        ) : (
          <label className="mg-tick">
            <input type="checkbox" checked={done} onChange={onToggle} />
            Gedaan
          </label>
        )}
      </div>
      <div className="mg-step-body">{children}</div>
    </li>
  );
}

function Shot({
  src,
  alt,
  caption,
  width,
  height,
}: {
  src: string;
  alt: string;
  caption: string;
  width: number;
  height: number;
}) {
  return (
    <figure className="mg-shot">
      <a href={src} target="_blank" rel="noreferrer" title="Groot openen">
        <img src={src} alt={alt} width={width} height={height} loading="lazy" />
      </a>
      <figcaption>{caption}</figcaption>
    </figure>
  );
}

function AddressStep({ client, email }: { client: MailClient; email: string }) {
  const intro = (
    <p className="mg-p">
      Mail naar je .be- en je .com-adres komt in dezelfde inbox. Nieuwe mails vertrekken voortaan
      vanaf {email}; een antwoord vertrekt vanaf het adres waarop de mail binnenkwam.
    </p>
  );
  if (client === "gmail") {
    return (
      <>
        {intro}
        <ol className="mg-list mg-ol">
          <li>
            Open Gmail in je browser, klik rechtsboven op het tandwiel en daarna op Alle
            instellingen bekijken.
          </li>
          <li>Kies bovenaan het tabblad Accounts.</li>
          <li>
            Zoek Mail sturen als. Staat {email} er nog niet? Klik op Nog een e-mailadres toevoegen,
            vul je naam en {email} in, laat Behandelen als alias aangevinkt en klik op Volgende
            stap. Bevestigen is niet nodig.
          </li>
          <li>Klik naast je .com-adres op als standaard instellen.</li>
          <li>
            Kies onder Bij het beantwoorden van een bericht: Beantwoorden vanaf hetzelfde adres waar
            het bericht naartoe is verzonden. Gmail bewaart dit meteen, ook voor de app op je gsm.
          </li>
        </ol>
        <Shot
          src="/email/guide/gmail-verzenden-als.png"
          alt="Gmail, Mail sturen als: het .com-adres staat op standaard en antwoorden vertrekken vanaf hetzelfde adres"
          caption="Zo staat het goed: .com is standaard, antwoorden vanaf hetzelfde adres."
          width={697}
          height={214}
        />
      </>
    );
  }
  if (client === "apple") {
    return (
      <>
        {intro}
        <p className="mg-p">Zet eerst Gmail goed (kies hierboven Gmail), daarna:</p>
        <ol className="mg-list mg-ol">
          <li>Open Mail en kies in de menubalk Mail › Instellingen.</li>
          <li>Klik op Accounts en selecteer links je Gold Estates-account.</li>
          <li>Open bij E-mailadres het keuzemenu en kies Wijzig e-mailadressen.</li>
          <li>Klik op +, vul je naam en {email} in en klik op OK.</li>
          <li>Kies in het veld E-mailadres je .com-adres en sluit het venster.</li>
        </ol>
        <div className="mg-shots">
          <Shot
            src="/email/guide/apple-1-account.jpg"
            alt="Apple Mail, Accounts met het account geselecteerd"
            caption="Stap 2: Accounts, je account geselecteerd."
            width={772}
            height={512}
          />
          <Shot
            src="/email/guide/apple-2-wijzig.jpg"
            alt="Apple Mail, venster Wijzig e-mailadressen"
            caption="Stap 3: Wijzig e-mailadressen."
            width={772}
            height={512}
          />
          <Shot
            src="/email/guide/apple-3-toegevoegd.jpg"
            alt="Apple Mail, het .com-adres toegevoegd"
            caption="Stap 4: het .com-adres toegevoegd."
            width={772}
            height={512}
          />
          <Shot
            src="/email/guide/apple-4-standaard.jpg"
            alt="Apple Mail, het .com-adres gekozen als e-mailadres"
            caption="Stap 5: .com gekozen als e-mailadres."
            width={772}
            height={512}
          />
        </div>
        <p className="mg-note">
          Apple Mail antwoordt vanzelf vanaf het adres waarop de mail binnenkwam, zolang dat adres
          in de lijst van stap 4 staat.
        </p>
      </>
    );
  }
  return (
    <>
      {intro}
      <p className="mg-p">
        Zet eerst Gmail goed (kies hierboven Gmail): Outlook verstuurt via Gmail.
      </p>
      <p className="mg-sub">Nieuwe Outlook en Outlook op het web</p>
      <ol className="mg-list mg-ol">
        <li>Klik op Nieuwe e-mail.</li>
        <li>Zie je geen veld Van? Ga naar het tabblad Opties en klik op Van weergeven.</li>
        <li>Klik op Van › Ander e-mailadres en typ {email}. Outlook onthoudt het adres.</li>
        <li>
          Standaard maken: Instellingen › Accounts › je account › Beheren, en zet het .com-adres als
          standaardafzender als die keuze er staat.
        </li>
      </ol>
      <p className="mg-sub">Klassieke Outlook (Windows, IMAP)</p>
      <p className="mg-p">
        Bestand › Accountinstellingen › Accountinstellingen, selecteer je account, klik op Wijzigen
        en vervang bij E-mailadres het .be-adres door {email}. Gebruikersnaam en wachtwoord blijven
        op .be. Klik op Volgende en Voltooien.
      </p>
      <p className="mg-note">
        Outlook kiest bij een antwoord niet altijd zelf het juiste adres. Kijk even naar het veld
        Van als een klant naar je .be-adres schreef.
      </p>
    </>
  );
}

function InstallStep({ client }: { client: MailClient }) {
  if (client === "gmail") {
    return (
      <ol className="mg-list mg-ol">
        <li>Gmail: tandwiel › Alle instellingen bekijken › tabblad Algemeen.</li>
        <li>Scrol naar Handtekening, klik op Nieuwe maken en noem ze Gold Estates.</li>
        <li>
          Klik in het tekstvak en plak (Cmd+V of Ctrl+V). Het vertrekbord en het logo zijn
          zichtbaar.
        </li>
        <li>
          Kies onder Standaardinstellingen voor handtekening je .com-adres en zet beide keuzemenu's
          op Gold Estates.
        </li>
        <li>Scrol naar onder en klik op Wijzigingen opslaan.</li>
      </ol>
    );
  }
  if (client === "apple") {
    return (
      <>
        <ol className="mg-list mg-ol">
          <li>Mail › Instellingen › tabblad Handtekeningen.</li>
          <li>Kies links je Gold Estates-account en klik onderaan op +. Naam: Gold Estates.</li>
          <li>Zet Gebruik altijd mijn standaardlettertype uit.</li>
          <li>Wis de voorbeeldtekst en plak met Cmd+V.</li>
          <li>Kies onderaan bij Kies handtekening de nieuwe handtekening en sluit het venster.</li>
        </ol>
        <p className="mg-note">
          Op iPhone en iPad lukt plakken met opmaak niet altijd. Stuur jezelf een mail met de
          handtekening vanuit Gmail of je Mac en kopieer ze daaruit.
        </p>
      </>
    );
  }
  return (
    <ol className="mg-list mg-ol">
      <li>
        Nieuwe Outlook en web: Instellingen › Accounts › Handtekeningen. Klassieke Outlook: Bestand
        › Opties › E-mail › Handtekeningen.
      </li>
      <li>Klik op Nieuwe handtekening, noem ze Gold Estates en plak met Ctrl+V.</li>
      <li>Kies ze als standaard voor nieuwe berichten en antwoorden en klik op Opslaan.</li>
    </ol>
  );
}

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Megaphone } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Destination } from "@/lib/meta/destinations";
import { createMetaDraft, getDraftDefaults, getPropertyMeta } from "@/lib/meta/meta.functions";

const eur = (n: number | null | undefined, digits = 0) =>
  n == null
    ? "—"
    : new Intl.NumberFormat("nl-BE", {
        style: "currency",
        currency: "EUR",
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }).format(n);

/**
 * PMS → pand: Meta figures of this home (90 days) and a form to make a paused draft campaign
 * (docs/meta-ads.md). The rules (name [PMS], max € 50/day, housing BE+NL, always paused) are
 * enforced on the server; the limits here only help.
 */
export function MetaPanel({ propertyId, canEdit }: { propertyId: number; canEdit: boolean }) {
  const qc = useQueryClient();
  const fetchMeta = useServerFn(getPropertyMeta);
  const fetchDefaults = useServerFn(getDraftDefaults);
  const create = useServerFn(createMetaDraft);
  const [formOpen, setFormOpen] = useState(false);

  const q = useQuery({
    queryKey: ["pms", "meta", "property", propertyId],
    queryFn: () => fetchMeta({ data: { propertyId, days: 90 } }),
    staleTime: 60_000,
  });
  const defaults = useQuery({
    queryKey: ["pms", "meta", "defaults", propertyId],
    queryFn: () => fetchDefaults({ data: { propertyId } }),
    enabled: formOpen,
    staleTime: 5 * 60_000,
  });

  const [budget, setBudget] = useState("20");
  const [destination, setDestination] = useState<Destination>("website");
  const [waText, setWaText] = useState("");
  const [formId, setFormId] = useState("");
  const [suffix, setSuffix] = useState("");
  const [headline, setHeadline] = useState("");
  const [text, setText] = useState("");
  useEffect(() => {
    if (defaults.data) {
      setHeadline((h) => h || defaults.data.headline);
      setText((t) => t || defaults.data.primaryText);
      setWaText((w) => w || defaults.data.whatsappText);
    }
  }, [defaults.data]);

  const budgetNumber = Number(budget.replace(",", "."));
  const budgetError =
    !Number.isFinite(budgetNumber) || budgetNumber < 1
      ? "Minimum € 1 per dag."
      : budgetNumber > 50
        ? "Maximum € 50 per dag."
        : null;

  const make = useMutation({
    mutationFn: () =>
      create({
        data: {
          propertyId,
          dailyBudgetEuro: budgetNumber,
          destination,
          ...(destination === "form" ? { leadFormId: formId.trim() } : {}),
          ...(destination === "whatsapp" ? { whatsappText: waText.trim() } : {}),
          ...(suffix.trim() ? { suffix: suffix.trim() } : {}),
          headline,
          primaryText: text,
        },
      }),
    onSuccess: (r) => {
      if (r.ok) setFormOpen(false);
      void qc.invalidateQueries({ queryKey: ["pms", "meta"] });
    },
  });

  const data = q.data;
  const f = data?.ok ? data.figures : null;
  const drafts = (data?.ok ? data.drafts : []) as unknown as Array<{
    id: number;
    name: string;
    status: string;
    error: string | null;
  }>;

  return (
    <section className="mt-6 border border-line bg-white">
      <h2 className="flex items-center gap-2 border-b border-line px-4 py-3 font-medium">
        <Megaphone className="size-4" /> Meta-advertentie
      </h2>
      <div className="px-4 py-3 text-sm">
        {data?.status.demo && (
          <p className="mb-3 text-xs text-muted-foreground">
            Demomodus (nog geen Meta-token): een concept wordt alleen in de PMS bewaard.
          </p>
        )}
        {data && !data.ok && (
          <p className="mb-3 text-xs text-red-700">
            Nog niet beschikbaar: db/pms/086_meta_ads.sql uitvoeren in AI Studio.
          </p>
        )}
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1">
          <dt className="text-muted-foreground">Uitgaven (90 d.)</dt>
          <dd className="num text-right">{eur(f?.spend ?? 0, 2)}</dd>
          <dt className="text-muted-foreground">Leads</dt>
          <dd className="num text-right">{f?.leads ?? 0}</dd>
          <dt className="text-muted-foreground">Bezichtigingen</dt>
          <dd className="num text-right">{f?.viewings ?? 0}</dd>
          <dt className="text-muted-foreground">Verkopen</dt>
          <dd className="num text-right">{f?.sales ?? 0}</dd>
          <dt className="text-muted-foreground">Kost per lead</dt>
          <dd className="num text-right">{eur(f?.costPerLead, 2)}</dd>
          <dt className="text-muted-foreground">Kost per verkoop</dt>
          <dd className="num text-right">{eur(f?.costPerSale)}</dd>
        </dl>

        {drafts.length > 0 && (
          <ul className="mt-3 space-y-1 border-t border-line pt-3 text-xs">
            {drafts.map((d) => (
              <li key={d.id}>
                <span className="font-medium">{d.name}</span>
                <span className="text-muted-foreground">
                  {" "}
                  ·{" "}
                  {d.status === "created"
                    ? "gepauzeerd, wacht op akkoord"
                    : d.status === "demo"
                      ? "demo"
                      : d.status === "failed"
                        ? "mislukt"
                        : "gepauzeerd"}
                </span>
                {d.error && <span className="block text-red-700">{d.error}</span>}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs">
          <Link to="/pms-admin/meta" className="underline underline-offset-2">
            Alle campagnes
          </Link>
        </p>

        {canEdit && !formOpen && (
          <Button variant="outline" className="mt-3 w-full" onClick={() => setFormOpen(true)}>
            Concept maken
          </Button>
        )}

        {canEdit && formOpen && (
          <form
            className="mt-4 space-y-3 border-t border-line pt-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!budgetError) make.mutate();
            }}
          >
            {defaults.isLoading && <p className="text-xs text-muted-foreground">Laden…</p>}
            {defaults.error && (
              <p className="text-xs text-red-700">{String(defaults.error.message)}</p>
            )}
            {defaults.data && (
              <p className="text-xs">
                <span className="text-muted-foreground">Naam: </span>
                {defaults.data.name}
                {suffix.trim() ? ` - ${suffix.trim()}` : ""}
              </p>
            )}
            <div>
              <Label htmlFor="meta-suffix">Toevoeging aan de naam (optioneel)</Label>
              <Input
                id="meta-suffix"
                value={suffix}
                maxLength={60}
                onChange={(e) => setSuffix(e.target.value)}
                placeholder="bv. Zeezicht"
              />
            </div>
            <div>
              <Label htmlFor="meta-budget">Dagbudget in euro (max. 50)</Label>
              <Input
                id="meta-budget"
                inputMode="decimal"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                aria-invalid={Boolean(budgetError)}
              />
              {budgetError && <p className="mt-1 text-xs text-red-700">{budgetError}</p>}
            </div>
            <fieldset>
              <legend className="text-sm font-medium">Leads via</legend>
              <label className="mt-1 flex min-h-8 items-center gap-2">
                <input
                  type="radio"
                  name="meta-dest"
                  checked={destination === "website"}
                  onChange={() => setDestination("website")}
                />
                De pagina van de woning op onze site
              </label>
              <label className="flex min-h-8 items-center gap-2">
                <input
                  type="radio"
                  name="meta-dest"
                  checked={destination === "form"}
                  onChange={() => setDestination("form")}
                />
                Een Meta-leadformulier
              </label>
              {destination === "form" && (
                <Input
                  className="mt-1"
                  value={formId}
                  onChange={(e) => setFormId(e.target.value)}
                  placeholder="ID van het formulier"
                  inputMode="numeric"
                />
              )}
              <label className="flex min-h-8 items-center gap-2">
                <input
                  type="radio"
                  name="meta-dest"
                  checked={destination === "whatsapp"}
                  onChange={() => setDestination("whatsapp")}
                />
                Een WhatsApp-gesprek met de bot (geen formulier)
              </label>
              {destination === "whatsapp" && (
                <div className="mt-1">
                  <Label htmlFor="meta-wa">Openingszin die al klaarstaat in WhatsApp</Label>
                  <textarea
                    id="meta-wa"
                    rows={3}
                    value={waText}
                    maxLength={300}
                    onChange={(e) => setWaText(e.target.value)}
                    className="w-full border border-input bg-white px-3 py-2 text-sm"
                  />
                  <p className="text-xs text-muted-foreground">
                    Laat de referentie van de woning erin staan: zo weet de bot over welke woning
                    het gaat.
                  </p>
                </div>
              )}
            </fieldset>
            <div>
              <Label htmlFor="meta-headline">Kop</Label>
              <Input
                id="meta-headline"
                value={headline}
                maxLength={120}
                onChange={(e) => setHeadline(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="meta-text">Tekst</Label>
              <textarea
                id="meta-text"
                rows={6}
                value={text}
                maxLength={2000}
                onChange={(e) => setText(e.target.value)}
                className="w-full border border-input bg-white px-3 py-2 text-sm"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Woningadvertentie voor België en Nederland, 18–65+, alle geslachten. Wordt gepauzeerd
              aangemaakt; aanzetten gebeurt pas na akkoord van Bruno.
            </p>
            <div className="flex gap-2">
              <Button
                type="submit"
                disabled={make.isPending || Boolean(budgetError) || !defaults.data}
              >
                {make.isPending ? "Bezig…" : "Concept maken (gepauzeerd)"}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setFormOpen(false)}>
                Annuleren
              </Button>
            </div>
          </form>
        )}
        {make.data && !make.data.ok && (
          <p className="mt-2 text-xs text-red-700">{make.data.error}</p>
        )}
        {make.data?.ok && (
          <p className="mt-2 text-xs">
            Concept gemaakt{make.data.demo ? " (demo, niet bij Meta)" : ", gepauzeerd bij Meta"}.
          </p>
        )}
        {make.error && <p className="mt-2 text-xs text-red-700">{String(make.error.message)}</p>}
      </div>
    </section>
  );
}

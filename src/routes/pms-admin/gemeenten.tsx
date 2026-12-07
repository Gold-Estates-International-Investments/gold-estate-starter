import { createFileRoute } from "@tanstack/react-router";
import { AreaTextsPanel } from "@/components/pms/area-texts-panel";

export const Route = createFileRoute("/pms-admin/gemeenten")({
  component: TownsPage,
});

/** PMS → Gemeenten (db/pms/089): read, adjust and approve the texts of the town pages. */
function TownsPage() {
  return (
    <div className="wrap py-8 md:py-12">
      <p className="label text-gold-ink">SEO &amp; Content</p>
      <h1 className="mt-2 text-4xl font-light tracking-[-0.03em] md:text-5xl">Gemeenten</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        De teksten van de gemeente- en wijkpagina's: ligging en sfeer, bereikbaarheid, voordelen,
        goed om te weten, voor wie, en vragen met antwoord. Claude schrijft elke nacht enkele
        gemeenten (de meeste woningen eerst) in het Vlaams en vertaalt ze in zes talen. Niets komt
        online zonder goedkeuring; goedgekeurd staat binnen 10 minuten op de site. Een gemeente
        zonder eigen pagina krijgt er dan een. Het marktblok (prijzen per soort woning) staat
        automatisch op elke pagina.
      </p>
      <AreaTextsPanel />
    </div>
  );
}

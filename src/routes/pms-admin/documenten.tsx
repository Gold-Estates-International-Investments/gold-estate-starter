import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { FileText, Trash2, Upload } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePmsAuth } from "@/lib/pms/auth";
import { db, formatDate } from "@/lib/pms/db";
import { SchemaHint } from "@/lib/pms/schema-hint";

export const Route = createFileRoute("/pms-admin/documenten")({
  component: DocumentsPage,
});

const BUCKET = "company-documents";

const CATEGORIES = {
  licence: "Vergunning",
  certificate: "Certificaat",
  contract: "Contract",
  insurance: "Verzekering",
  other: "Andere",
} as const;
type Category = keyof typeof CATEGORIES;

interface Doc {
  id: number;
  title: string;
  category: Category;
  file_path: string;
  file_name: string;
  expires_on: string | null;
  notes: string | null;
  created_at: string;
}

/** Days until a date (negative when past). */
function daysUntil(date: string) {
  const end = new Date(`${date}T00:00:00`);
  return Math.ceil((end.getTime() - Date.now()) / 864e5);
}

function Expiry({ date }: { date: string | null }) {
  if (!date) return <span className="text-muted-foreground">—</span>;
  const d = daysUntil(date);
  const label = new Date(`${date}T00:00:00`).toLocaleDateString("nl-BE", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const cls =
    d < 0
      ? "bg-red-50 text-red-800"
      : d <= 90
        ? "bg-amber-50 text-amber-800"
        : "bg-emerald-50 text-emerald-800";
  const note = d < 0 ? "verlopen" : d <= 90 ? `nog ${d} dagen` : "geldig";
  return (
    <span className={`inline-block px-2 py-0.5 text-xs ${cls}`}>
      {label} · {note}
    </span>
  );
}

function DocumentsPage() {
  const auth = usePmsAuth();
  const qc = useQueryClient();
  const [error, setError] = useState("");

  const docs = useQuery({
    queryKey: ["pms", "documents"],
    enabled: auth.isAdmin,
    queryFn: async () => {
      const { data, error } = await db
        .from("company_documents")
        .select("id, title, category, file_path, file_name, expires_on, notes, created_at")
        .order("expires_on", { ascending: true, nullsFirst: false })
        .order("title");
      if (error) throw error;
      return (data ?? []) as Doc[];
    },
  });

  const upload = useMutation({
    mutationFn: async (form: HTMLFormElement) => {
      const data = new FormData(form);
      const file = data.get("file");
      if (!(file instanceof File) || !file.size) throw new Error("Kies een bestand.");
      const title = String(data.get("title") ?? "").trim() || file.name;
      const safe = file.name
        .normalize("NFKD")
        .replace(/[^\w.-]+/g, "-")
        .slice(-80);
      const path = `${Date.now()}-${safe}`;
      const up = await db.storage.from(BUCKET).upload(path, file, { contentType: file.type });
      if (up.error) throw up.error;
      const ins = await db.from("company_documents").insert({
        title,
        category: String(data.get("category") ?? "other"),
        file_path: path,
        file_name: file.name,
        expires_on: String(data.get("expires_on") ?? "") || null,
        notes: String(data.get("notes") ?? "").trim() || null,
      });
      if (ins.error) {
        await db.storage.from(BUCKET).remove([path]);
        throw ins.error;
      }
      form.reset();
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Opladen mislukt."),
    onSuccess: () => {
      setError("");
      return qc.invalidateQueries({ queryKey: ["pms", "documents"] });
    },
  });

  const remove = useMutation({
    mutationFn: async (doc: Doc) => {
      const del = await db.from("company_documents").delete().eq("id", doc.id);
      if (del.error) throw del.error;
      await db.storage.from(BUCKET).remove([doc.file_path]);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["pms", "documents"] }),
  });

  /** Opens the file with a link that works for one minute (the store is private). */
  const open = async (doc: Doc) => {
    const win = window.open("", "_blank");
    const { data, error } = await db.storage.from(BUCKET).createSignedUrl(doc.file_path, 60);
    if (error || !data) {
      win?.close();
      setError(error?.message ?? "Openen mislukt.");
      return;
    }
    if (win) win.location.href = data.signedUrl;
    else window.location.href = data.signedUrl;
  };

  if (!auth.isAdmin) {
    return (
      <div className="wrap py-12">
        <h1 className="text-3xl font-light">Documenten</h1>
        <p className="mt-3 text-muted-foreground">Alleen beheerders kunnen documenten bekijken.</p>
      </div>
    );
  }

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    upload.mutate(e.currentTarget);
  };

  return (
    <div className="wrap py-8 md:py-12">
      <p className="label text-gold-ink">Bedrijf</p>
      <h1 className="mt-2 text-4xl font-light tracking-[-0.03em] md:text-5xl">Documenten</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        Vergunningen, certificaten en contracten van Gold Estates en de vennootschappen. Alleen
        beheerders zien deze pagina; bestanden staan in een afgeschermde opslag en openen met een
        link die één minuut geldig is. Documenten die binnen 90 dagen vervallen, kleuren oranje.
      </p>

      {docs.error && <SchemaHint error={docs.error} />}

      <div className="mt-6 overflow-x-auto bg-white">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr className="border-b border-line">
              <th className="px-3 py-2 font-medium">Document</th>
              <th className="px-3 py-2 font-medium">Soort</th>
              <th className="px-3 py-2 font-medium">Vervaldatum</th>
              <th className="px-3 py-2 font-medium">Toegevoegd</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {(docs.data ?? []).map((d) => (
              <tr key={d.id} className="border-b border-line last:border-0">
                <td className="px-3 py-2">
                  <button
                    type="button"
                    onClick={() => void open(d)}
                    className="flex items-center gap-2 text-left font-medium hover:underline"
                  >
                    <FileText className="size-4 shrink-0 text-gold-ink" /> {d.title}
                  </button>
                  <div className="text-xs text-muted-foreground">
                    {d.file_name}
                    {d.notes ? ` · ${d.notes}` : ""}
                  </div>
                </td>
                <td className="px-3 py-2">{CATEGORIES[d.category]}</td>
                <td className="px-3 py-2">
                  <Expiry date={d.expires_on} />
                </td>
                <td className="px-3 py-2 text-xs text-muted-foreground">
                  {formatDate(d.created_at)}
                </td>
                <td className="px-3 py-2 text-right">
                  <button
                    type="button"
                    aria-label={`${d.title} verwijderen`}
                    className="p-1 text-muted-foreground hover:text-red-700"
                    onClick={() => {
                      if (window.confirm(`“${d.title}” definitief verwijderen?`)) remove.mutate(d);
                    }}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </td>
              </tr>
            ))}
            {docs.data && docs.data.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                  Nog geen documenten.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <form
        onSubmit={onSubmit}
        className="mt-8 grid max-w-3xl gap-3 border border-line bg-white p-5"
      >
        <h2 className="label text-muted-foreground">Document toevoegen</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm">
            Titel
            <Input name="title" placeholder="Bv. Handelsvergunning ESTE Properties" />
          </label>
          <label className="grid gap-1 text-sm">
            Soort
            <select name="category" className="h-9 border border-input bg-white px-3 text-sm">
              {(Object.keys(CATEGORIES) as Category[]).map((c) => (
                <option key={c} value={c}>
                  {CATEGORIES[c]}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            Vervaldatum (optioneel)
            <Input name="expires_on" type="date" />
          </label>
          <label className="grid gap-1 text-sm">
            Notitie (optioneel)
            <Input name="notes" placeholder="Bv. vergunningnr. 1030116" />
          </label>
        </div>
        <label className="grid gap-1 text-sm">
          Bestand (pdf of afbeelding, max. 25 MB)
          <Input name="file" type="file" accept=".pdf,image/*" required />
        </label>
        {error && <p className="text-sm text-red-700">{error}</p>}
        <div>
          <Button type="submit" disabled={upload.isPending}>
            <Upload className="size-4" /> {upload.isPending ? "Bezig…" : "Opladen"}
          </Button>
        </div>
      </form>
    </div>
  );
}

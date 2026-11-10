import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePmsAuth } from "@/lib/pms/auth";
import { db } from "@/lib/pms/db";
import { SchemaHint } from "@/lib/pms/schema-hint";

/** Create a property by hand. It starts offline; finish it on its edit page. */
export const Route = createFileRoute("/pms-admin/panden/nieuw")({
  component: NewProperty,
});

function NewProperty() {
  const auth = usePmsAuth();
  const navigate = useNavigate();
  const [f, setF] = useState({
    type_id: "",
    operation: "sale",
    condition: "new_build",
    province: "",
    town: "",
    area: "",
    price: "",
    bedrooms: "",
    bathrooms: "",
    built_m2: "",
    title: "",
  });
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));

  const types = useQuery({
    queryKey: ["pms", "property-types"],
    queryFn: async () => {
      const { data, error } = await db
        .from("property_types")
        .select("id, code, name_i18n")
        .order("code");
      if (error) throw error;
      return data ?? [];
    },
  });

  const create = useMutation({
    mutationFn: async () => {
      const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));
      const ins = await db
        .from("properties")
        .insert({
          source: "manual",
          published: false,
          text_status: "done",
          type_id: f.type_id ? Number(f.type_id) : null,
          operation: f.operation,
          condition: f.condition,
          country_code: "es",
          province: f.province || null,
          town: f.town || null,
          area: f.area || null,
          price: num(f.price),
          bedrooms: num(f.bedrooms),
          bathrooms: num(f.bathrooms),
          built_m2: num(f.built_m2),
          created_by: auth.session?.user.id,
          updated_by: auth.session?.user.id,
        })
        .select("id")
        .single();
      if (ins.error) throw ins.error;
      if (f.title.trim()) {
        const tr = await db.from("property_translations").insert({
          property_id: ins.data.id,
          locale: "nl-be",
          title: f.title.trim(),
          origin: "manual",
          locked: true,
        });
        if (tr.error) throw tr.error;
      }
      await db.from("property_changes").insert({
        property_id: ins.data.id,
        user_id: auth.session?.user.id,
        action: "created",
      });
      return ins.data.id as number;
    },
    onSuccess: (id) =>
      void navigate({ to: "/pms-admin/panden/$propertyId", params: { propertyId: String(id) } }),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    create.mutate();
  }

  const field = (k: keyof typeof f, label: string, props: Record<string, unknown> = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={`n-${k}`}>{label}</Label>
      <Input id={`n-${k}`} value={f[k]} onChange={(e) => set(k, e.target.value)} {...props} />
    </div>
  );

  return (
    <div className="wrap py-8 md:py-12">
      <Link
        to="/pms-admin/panden"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-ink"
      >
        <ArrowLeft className="size-4" /> Alle panden
      </Link>
      <h1 className="mt-4 text-4xl font-light tracking-[-0.03em] md:text-5xl">Pand toevoegen</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        Vul de basis in. Het pand krijgt automatisch een GE-referentie en staat eerst offline;
        foto's, teksten in alle talen en de overige gegevens voeg je daarna toe.
      </p>
      {!auth.isEditor && (
        <p className="mt-4 text-sm text-destructive">
          Alleen beheerders en medewerkers kunnen panden toevoegen.
        </p>
      )}
      <form onSubmit={onSubmit} className="mt-6 grid max-w-3xl gap-4 bg-white p-6 md:grid-cols-2">
        <div className="md:col-span-2">
          {field("title", "Titel (Vlaams)", {
            placeholder: "Bv. Zonnig penthouse met zicht op zee in Altea",
          })}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="n-type">Type</Label>
          <select
            id="n-type"
            value={f.type_id}
            onChange={(e) => set("type_id", e.target.value)}
            className="h-9 w-full border border-input bg-white px-3 text-sm"
          >
            <option value="">Kies…</option>
            {(types.data ?? []).map((t) => (
              <option key={t.id} value={t.id}>
                {(t.name_i18n as Record<string, string>)?.["en"] ?? t.code}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="n-op">Aanbod</Label>
            <select
              id="n-op"
              value={f.operation}
              onChange={(e) => set("operation", e.target.value)}
              className="h-9 w-full border border-input bg-white px-3 text-sm"
            >
              <option value="sale">Verkoop</option>
              <option value="rent_long">Huur lang</option>
              <option value="rent_short">Huur kort</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="n-cond">Staat</Label>
            <select
              id="n-cond"
              value={f.condition}
              onChange={(e) => set("condition", e.target.value)}
              className="h-9 w-full border border-input bg-white px-3 text-sm"
            >
              <option value="new_build">Nieuwbouw</option>
              <option value="resale">Herverkoop</option>
            </select>
          </div>
        </div>
        {field("province", "Provincie", { required: true, placeholder: "Bv. Alicante" })}
        {field("town", "Plaats", { required: true, placeholder: "Bv. Altea" })}
        {field("area", "Wijk / zone")}
        {field("price", "Prijs (€)", { inputMode: "decimal" })}
        {field("bedrooms", "Slaapkamers", { inputMode: "numeric" })}
        {field("bathrooms", "Badkamers", { inputMode: "numeric" })}
        {field("built_m2", "Bebouwde m²", { inputMode: "decimal" })}
        {create.error && (
          <div className="md:col-span-2">
            <SchemaHint error={create.error} />
          </div>
        )}
        <div className="md:col-span-2">
          <Button type="submit" disabled={create.isPending || !auth.isEditor}>
            {create.isPending ? "Aanmaken…" : "Pand aanmaken"}
          </Button>
        </div>
      </form>
    </div>
  );
}

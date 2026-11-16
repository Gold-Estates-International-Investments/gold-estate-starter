import { useQuery, useQueryClient } from "@tanstack/react-query";
import { shrinkImage } from "@/lib/shrink-image";
import { ArrowLeft, ArrowRight, Check, ImagePlus, Images, Star, Trash2, X } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/pms/db";
import { imageUrl } from "@/lib/pms/property-media";
import { SchemaHint } from "@/lib/pms/schema-hint";

/** Project photos (db/pms/035): the first one is the featured photo on the website. */
interface ProjectImage {
  id: number;
  position: number;
  source_url: string | null;
  storage_path: string | null;
}

interface UnitPhotos {
  id: number;
  reference: string;
  property_images: Array<{
    id: number;
    position: number;
    source_url: string | null;
    storage_path: string | null;
    hidden?: boolean;
  }>;
}

export function ProjectPhotos({ projectId, canEdit }: { projectId: number; canEdit: boolean }) {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const [order, setOrder] = useState<ProjectImage[] | null>(null);
  const [picking, setPicking] = useState(false);

  const photos = useQuery({
    queryKey: ["pms", "project-images", projectId],
    queryFn: async () => {
      const { data, error } = await db
        .from("project_images")
        .select("id, position, source_url, storage_path")
        .eq("project_id", projectId)
        .order("position")
        .order("id");
      if (error) throw error;
      return (data ?? []) as ProjectImage[];
    },
  });
  const list = order ?? photos.data ?? [];

  /** Keeps the project's cover (used in PMS lists) equal to the featured photo. */
  async function syncCover(first: ProjectImage | undefined) {
    await db
      .from("projects")
      .update({ cover_image_url: first ? imageUrl(first) : null })
      .eq("id", projectId);
  }

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await task();
      await qc.invalidateQueries({ queryKey: ["pms"] });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
      setOrder(null);
    }
  }

  const saveOrder = (next: ProjectImage[]) => {
    setOrder(next);
    return run(async () => {
      const changed = next
        .map((img, position) => ({ img, position }))
        .filter(({ img, position }) => img.position !== position);
      const results = await Promise.all(
        changed.map(({ img, position }) =>
          db.from("project_images").update({ position }).eq("id", img.id),
        ),
      );
      const failed = results.find((r) => r.error);
      if (failed?.error) throw failed.error;
      await syncCover(next[0]);
    });
  };

  const moveTo = (from: number, to: number) => {
    if (from === to || to < 0 || to >= list.length) return;
    const next = [...list];
    const [img] = next.splice(from, 1);
    next.splice(to, 0, img!);
    void saveOrder(next);
  };

  const remove = (img: ProjectImage) =>
    run(async () => {
      const res = await db.from("project_images").delete().eq("id", img.id);
      if (res.error) throw res.error;
      // Only photos uploaded for the project itself are deleted from storage (not unit photos).
      if (img.storage_path?.startsWith(`projects/${projectId}/`))
        await db.storage.from("property-images").remove([img.storage_path]);
      await syncCover(list.filter((x) => x.id !== img.id)[0]);
    });

  const nextPosition = () => list.reduce((m, i) => Math.max(m, i.position), -1) + 1;

  const upload = (files: FileList | null) =>
    run(async () => {
      if (!files?.length) return;
      let pos = nextPosition();
      for (const file of Array.from(files)) {
        if (!file.type.startsWith("image/")) continue;
        const img = await shrinkImage(file);
        const path = `projects/${projectId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${img.ext}`;
        const up = await db.storage
          .from("property-images")
          .upload(path, img.blob, { contentType: img.type });
        if (up.error) throw up.error;
        const ins = await db
          .from("project_images")
          .insert({ project_id: projectId, position: pos++, storage_path: path });
        if (ins.error) throw ins.error;
      }
      if (!list.length) {
        const first = await db
          .from("project_images")
          .select("id, position, source_url, storage_path")
          .eq("project_id", projectId)
          .order("position")
          .limit(1);
        await syncCover((first.data ?? [])[0] as ProjectImage | undefined);
      }
    });

  const addFromUnits = (
    picked: Array<{ source_url: string | null; storage_path: string | null }>,
  ) =>
    run(async () => {
      let pos = nextPosition();
      const rows = picked.map((p) => ({ project_id: projectId, position: pos++, ...p }));
      const ins = await db.from("project_images").insert(rows);
      if (ins.error) throw ins.error;
      if (!list.length) await syncCover(rows[0] as unknown as ProjectImage);
      setPicking(false);
    });

  return (
    <section className="mt-10 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="label text-gold-ink">Projectfoto's (website)</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {list.length
              ? `${list.length} foto's. De eerste is de uitgelichte foto; op de website wisselen ze elkaar af (fade in/out), te beginnen bij de uitgelichte.`
              : "Nog geen eigen projectfoto's: de website toont nu de hoofdfoto's van de units."}
          </p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setPicking(true)}
              disabled={busy}
            >
              <Images className="size-4" /> Kies uit unitfoto's
            </Button>
            <Button type="button" onClick={() => input.current?.click()} disabled={busy}>
              <ImagePlus className="size-4" /> Foto's opladen
            </Button>
            <input
              ref={input}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                void upload(e.target.files);
                e.target.value = "";
              }}
            />
          </div>
        )}
      </div>
      {busy && <p className="mt-3 text-sm text-muted-foreground">Bezig…</p>}
      {(error ?? photos.error) != null && <SchemaHint error={error ?? photos.error} />}
      {canEdit && list.length > 1 && (
        <p className="mt-2 text-xs text-muted-foreground">
          Sleep een foto naar een andere plaats, of klik op het sterretje om er de uitgelichte foto
          van te maken.
        </p>
      )}
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {list.map((img, i) => {
          const url = imageUrl(img);
          return (
            <figure
              key={img.id}
              draggable={canEdit && !busy}
              onDragStart={(e) => {
                setDrag(i);
                e.dataTransfer.effectAllowed = "move";
              }}
              onDragOver={(e) => {
                if (drag == null) return;
                e.preventDefault();
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (drag != null) moveTo(drag, i);
                setDrag(null);
              }}
              onDragEnd={() => setDrag(null)}
              className={`group relative bg-paper ${canEdit ? "cursor-grab active:cursor-grabbing" : ""} ${drag === i ? "opacity-40" : ""}`}
            >
              <div className="aspect-[4/3] overflow-hidden">
                {url && (
                  <img
                    src={url}
                    alt=""
                    loading="lazy"
                    draggable={false}
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
              {i === 0 && (
                <span className="absolute left-2 top-2 inline-flex items-center gap-1 bg-gold px-2 py-0.5 text-[10px] font-bold text-ink">
                  <Star className="size-3 fill-current" /> UITGELICHT
                </span>
              )}
              {canEdit && (
                <figcaption className="flex items-center justify-between gap-1 p-1">
                  <div className="flex gap-1">
                    <button
                      type="button"
                      aria-label="Naar voren"
                      title="Naar voren"
                      disabled={busy || i === 0}
                      onClick={() => moveTo(i, i - 1)}
                      className="p-1 disabled:opacity-30"
                    >
                      <ArrowLeft className="size-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Naar achteren"
                      title="Naar achteren"
                      disabled={busy || i === list.length - 1}
                      onClick={() => moveTo(i, i + 1)}
                      className="p-1 disabled:opacity-30"
                    >
                      <ArrowRight className="size-4" />
                    </button>
                    {i > 0 && (
                      <button
                        type="button"
                        aria-label="Uitgelichte foto maken"
                        title="Uitgelichte foto maken"
                        disabled={busy}
                        onClick={() => moveTo(i, 0)}
                        className="p-1 text-gold-ink"
                      >
                        <Star className="size-4" />
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label="Verwijderen"
                    title="Verwijderen"
                    disabled={busy}
                    onClick={() =>
                      window.confirm("Deze foto uit het project halen?") && void remove(img)
                    }
                    className="p-1 text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </figcaption>
              )}
            </figure>
          );
        })}
      </div>
      {picking && (
        <UnitPhotoPicker
          projectId={projectId}
          taken={new Set(list.map((x) => x.storage_path ?? x.source_url ?? ""))}
          busy={busy}
          onCancel={() => setPicking(false)}
          onAdd={(picked) => void addFromUnits(picked)}
        />
      )}
    </section>
  );
}

/** Choose photos from the project's units (the units keep their own photos). */
function UnitPhotoPicker({
  projectId,
  taken,
  busy,
  onCancel,
  onAdd,
}: {
  projectId: number;
  taken: Set<string>;
  busy: boolean;
  onCancel: () => void;
  onAdd: (picked: Array<{ source_url: string | null; storage_path: string | null }>) => void;
}) {
  const [picked, setPicked] = useState<
    Map<number, { source_url: string | null; storage_path: string | null }>
  >(new Map());
  const units = useQuery({
    queryKey: ["pms", "project-unit-photos", projectId],
    queryFn: async () => {
      const { data, error } = await db
        .from("properties")
        .select("id, reference, property_images(id, position, source_url, storage_path, hidden)")
        .eq("project_id", projectId)
        .is("archived_at", null)
        .order("reference");
      if (error) throw error;
      return (data ?? []) as unknown as UnitPhotos[];
    },
  });
  const toggle = (img: UnitPhotos["property_images"][number]) =>
    setPicked((m) => {
      const n = new Map(m);
      if (n.has(img.id)) n.delete(img.id);
      else n.set(img.id, { source_url: img.source_url, storage_path: img.storage_path });
      return n;
    });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Kies uit unitfoto's"
    >
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col bg-white">
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <h3 className="font-medium">Kies foto's van de units</h3>
          <button type="button" onClick={onCancel} aria-label="Sluiten" className="p-1">
            <X className="size-5" />
          </button>
        </div>
        <div className="overflow-y-auto p-5">
          {units.error != null && <SchemaHint error={units.error} />}
          {(units.data ?? []).map((u) => {
            const imgs = (u.property_images ?? [])
              .filter((i) => !i.hidden)
              .sort((a, b) => a.position - b.position);
            if (!imgs.length) return null;
            return (
              <div key={u.id} className="mb-5">
                <p className="mb-2 text-xs font-semibold text-muted-foreground">{u.reference}</p>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8">
                  {imgs.map((img) => {
                    const url = imageUrl(img);
                    const already = taken.has(img.storage_path ?? img.source_url ?? "");
                    const on = picked.has(img.id);
                    return (
                      <button
                        key={img.id}
                        type="button"
                        disabled={already}
                        onClick={() => toggle(img)}
                        className={`relative aspect-[4/3] overflow-hidden bg-paper ${on ? "ring-4 ring-gold" : ""} ${already ? "opacity-30" : ""}`}
                        title={already ? "Staat al in het project" : undefined}
                      >
                        {url && (
                          <img
                            src={url}
                            alt=""
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        )}
                        {on && (
                          <span className="absolute right-1 top-1 bg-gold p-0.5 text-ink">
                            <Check className="size-3" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        <div className="flex items-center justify-between border-t border-line px-5 py-3">
          <span className="text-sm text-muted-foreground">{picked.size} gekozen</span>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onCancel}>
              Annuleren
            </Button>
            <Button
              type="button"
              disabled={!picked.size || busy}
              onClick={() => onAdd([...picked.values()])}
            >
              Toevoegen aan project
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

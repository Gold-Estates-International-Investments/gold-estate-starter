import { Camera, Palette, Search, Shuffle, Sparkles, Trash2 } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { searchPexels, type PexelsPhoto } from "@/lib/pms/pexels.functions";
import { usePmsAuth } from "@/lib/pms/auth";
import { db } from "@/lib/pms/db";
import { PmsAvatar } from "./avatar";
import {
  CARTOON_STYLES,
  cartoonize,
  loadSquare,
  toDataUrl,
  toWebp,
  type CartoonStyle,
} from "./cartoonize";

/** Illustrated avatar styles from DiceBear (open source, free to use). */
const STYLES = ["notionists", "lorelei", "adventurer", "avataaars", "personas", "micah"] as const;

function randomSeed() {
  return Math.random().toString(36).slice(2, 10);
}

function proposals() {
  return STYLES.flatMap((style) =>
    [randomSeed(), randomSeed()].map(
      (seed) =>
        `https://api.dicebear.com/9.x/${style}/svg?seed=${seed}&backgroundColor=f6f5f2,dcd9d1,cbbb88`,
    ),
  );
}

/** Crops the picture to a centred square and returns a 512×512 WebP. */
async function squareWebp(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("Deze afbeelding kan niet gelezen worden."));
      i.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Je browser ondersteunt dit niet.");
    ctx.drawImage(
      img,
      (img.naturalWidth - side) / 2,
      (img.naturalHeight - side) / 2,
      side,
      side,
      0,
      0,
      512,
      512,
    );
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Omzetten mislukt."))),
        "image/webp",
        0.88,
      ),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function AvatarEditor() {
  const auth = usePmsAuth();
  const userId = auth.session?.user.id;
  const fileInput = useRef<HTMLInputElement>(null);
  const drawInput = useRef<HTMLInputElement>(null);
  const [drawings, setDrawings] = useState<Array<{
    style: CartoonStyle;
    label: string;
    preview: string;
    data: ImageData;
  }> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [options, setOptions] = useState<string[] | null>(null);
  const [searching, setSearching] = useState(false);

  async function save(avatarUrl: string | null) {
    if (!userId) return;
    const res = await db.from("profiles").update({ avatar_url: avatarUrl }).eq("id", userId);
    if (res.error) throw res.error;
    await auth.refresh();
  }

  /** Removes earlier uploads, keeping `keep` (if given). */
  async function cleanUploads(keep?: string) {
    if (!userId) return;
    const { data } = await db.storage.from("avatars").list(userId);
    const old = (data ?? []).map((f) => `${userId}/${f.name}`).filter((p) => p !== keep);
    if (old.length) await db.storage.from("avatars").remove(old);
  }

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  function onFile(file: File | undefined) {
    if (!file || !userId) return;
    void run(async () => {
      if (!file.type.startsWith("image/"))
        throw new Error("Kies een afbeelding (JPG, PNG, WebP…).");
      if (file.size > 15 * 1024 * 1024) throw new Error("De afbeelding is groter dan 15 MB.");
      await uploadBlob(await squareWebp(file));
    });
  }

  async function uploadBlob(blob: Blob) {
    if (!userId) return;
    const path = `${userId}/avatar-${Date.now()}.webp`;
    const up = await db.storage
      .from("avatars")
      .upload(path, blob, { contentType: "image/webp", upsert: true });
    if (up.error) throw up.error;
    const { data } = db.storage.from("avatars").getPublicUrl(path);
    await save(data.publicUrl);
    await cleanUploads(path);
    setOptions(null);
    setDrawings(null);
  }

  function onDrawFile(file: File | undefined) {
    if (!file) return;
    void run(async () => {
      if (!file.type.startsWith("image/"))
        throw new Error("Kies een afbeelding (JPG, PNG, WebP…).");
      setOptions(null);
      setSearching(false);
      const square = await loadSquare(file);
      // Let the "Bezig…" message paint before the heavy pixel work.
      await new Promise((r) => setTimeout(r, 30));
      setDrawings(
        CARTOON_STYLES.map((s) => {
          const data = cartoonize(square, s.id);
          return { style: s.id, label: s.label, preview: toDataUrl(data), data };
        }),
      );
    });
  }

  return (
    <section className="mt-6 max-w-2xl bg-white p-5">
      <div className="flex flex-wrap items-center gap-5">
        <PmsAvatar
          size="xl"
          url={auth.profile?.avatar_url}
          name={auth.profile?.full_name}
          email={auth.session?.user.email}
        />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="pms-chip motion-pop"
            disabled={busy}
            onClick={() => fileInput.current?.click()}
          >
            <Camera className="pms-ico" aria-hidden="true" /> Foto uploaden
          </button>
          <button
            type="button"
            className="pms-chip motion-wiggle"
            disabled={busy}
            onClick={() => {
              setSearching(false);
              setDrawings(null);
              setOptions(proposals());
            }}
          >
            <Sparkles className="pms-ico" aria-hidden="true" /> Avatar kiezen
          </button>
          <button
            type="button"
            className="pms-chip motion-spin"
            disabled={busy}
            onClick={() => drawInput.current?.click()}
          >
            <Palette className="pms-ico" aria-hidden="true" /> Tekening van foto
          </button>
          <button
            type="button"
            className="pms-chip motion-bounce"
            disabled={busy}
            onClick={() => {
              setOptions(null);
              setDrawings(null);
              setSearching(true);
            }}
          >
            <Search className="pms-ico" aria-hidden="true" /> Zoeken op het web
          </button>
          {auth.profile?.avatar_url && (
            <button
              type="button"
              className="pms-chip motion-nudge"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await save(null);
                  await cleanUploads();
                })
              }
            >
              <Trash2 className="pms-ico" aria-hidden="true" /> Verwijderen
            </button>
          )}
        </div>
        <input
          ref={drawInput}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            onDrawFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            onFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>

      {busy && <p className="mt-3 text-sm text-muted-foreground">Bezig…</p>}
      {error && <p className="mt-3 text-sm text-destructive">{error}</p>}

      {drawings && (
        <div className="mt-5 border-t border-line pt-5">
          <p className="text-sm text-muted-foreground">
            Kies een stijl. Je foto is in je browser omgezet en is nergens naartoe gestuurd.
          </p>
          <div className="mt-4 grid grid-cols-3 gap-4 sm:max-w-md">
            {drawings.map((d) => (
              <button
                key={d.style}
                type="button"
                disabled={busy}
                className="group grid gap-2 text-center text-sm"
                onClick={() => void run(async () => uploadBlob(await toWebp(d.data)))}
              >
                <span className="pms-avatar-option block">
                  <img src={d.preview} alt={`Tekening, stijl ${d.label}`} />
                </span>
                <span className="group-hover:text-gold-ink">{d.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {searching && (
        <PexelsSearch
          disabled={busy}
          onPick={(url) =>
            void run(async () => {
              await save(url);
              await cleanUploads();
              setSearching(false);
            })
          }
        />
      )}

      {options && (
        <div className="mt-5 border-t border-line pt-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">Klik op een avatar om hem te gebruiken.</p>
            <button
              type="button"
              className="pms-chip motion-spin"
              onClick={() => setOptions(proposals())}
            >
              <Shuffle className="pms-ico" aria-hidden="true" /> Andere voorstellen
            </button>
          </div>
          <div className="mt-4 grid grid-cols-4 gap-3 sm:grid-cols-6">
            {options.map((url) => (
              <button
                key={url}
                type="button"
                disabled={busy}
                className="pms-avatar-option"
                onClick={() =>
                  void run(async () => {
                    await save(url);
                    await cleanUploads();
                    setOptions(null);
                  })
                }
              >
                <img src={url} alt="Avatarvoorstel" loading="lazy" />
              </button>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Illustraties: DiceBear (vrij te gebruiken).
          </p>
        </div>
      )}
    </section>
  );
}

/** Search free photos on Pexels and pick one as profile picture. */
function PexelsSearch({ onPick, disabled }: { onPick: (url: string) => void; disabled: boolean }) {
  const [query, setQuery] = useState("");
  const [photos, setPhotos] = useState<PexelsPhoto[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);

  async function load(nextPage: number) {
    setLoading(true);
    setError(null);
    try {
      const res = await searchPexels({ data: { query, page: nextPage } });
      setPhotos((prev) => (nextPage === 1 ? res.photos : [...prev, ...res.photos]));
      setHasMore(res.hasMore);
      setPage(nextPage);
      setSearched(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (query.trim().length >= 2) void load(1);
  }

  return (
    <div className="mt-5 border-t border-line pt-5">
      <form onSubmit={onSubmit} className="flex gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Bv. zee, golf, Marbella, hond…"
          className="h-[38px] min-w-0 flex-1 border border-input bg-white px-3 text-sm"
          autoFocus
        />
        <button type="submit" className="pms-chip motion-bounce" disabled={loading}>
          <Search className="pms-ico" aria-hidden="true" /> Zoeken
        </button>
      </form>

      {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
      {loading && photos.length === 0 && (
        <p className="mt-3 text-sm text-muted-foreground">Zoeken…</p>
      )}
      {searched && !loading && photos.length === 0 && !error && (
        <p className="mt-3 text-sm text-muted-foreground">
          Geen foto's gevonden. Probeer een ander woord.
        </p>
      )}

      {photos.length > 0 && (
        <>
          <p className="mt-4 text-sm text-muted-foreground">
            Klik op een foto om hem te gebruiken.
          </p>
          <div className="mt-3 grid grid-cols-4 gap-3 sm:grid-cols-6">
            {photos.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={disabled}
                className="pms-avatar-option"
                title={`Foto: ${p.photographer} (Pexels)`}
                onClick={() => onPick(p.avatar)}
              >
                <img src={p.thumb} alt={p.alt} loading="lazy" />
              </button>
            ))}
          </div>
          {hasMore && (
            <button
              type="button"
              className="pms-chip motion-bounce mt-4"
              disabled={loading}
              onClick={() => void load(page + 1)}
            >
              {loading ? "Laden…" : "Meer foto's"}
            </button>
          )}
        </>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        Foto's van{" "}
        <a href="https://www.pexels.com" target="_blank" rel="noreferrer" className="underline">
          Pexels
        </a>{" "}
        (gratis te gebruiken).
      </p>
    </div>
  );
}

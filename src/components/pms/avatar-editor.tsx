import { Camera, Shuffle, Sparkles, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { usePmsAuth } from "@/lib/pms/auth";
import { db } from "@/lib/pms/db";
import { PmsAvatar } from "./avatar";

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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [options, setOptions] = useState<string[] | null>(null);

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
      const blob = await squareWebp(file);
      const path = `${userId}/avatar-${Date.now()}.webp`;
      const up = await db.storage
        .from("avatars")
        .upload(path, blob, { contentType: "image/webp", upsert: true });
      if (up.error) throw up.error;
      const { data } = db.storage.from("avatars").getPublicUrl(path);
      await save(data.publicUrl);
      await cleanUploads(path);
      setOptions(null);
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
            onClick={() => setOptions(proposals())}
          >
            <Sparkles className="pms-ico" aria-hidden="true" /> Avatar kiezen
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

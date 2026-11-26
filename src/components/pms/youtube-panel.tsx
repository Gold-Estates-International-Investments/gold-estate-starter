import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Copy, RefreshCw, Sparkles, Youtube } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/pms/db";
import { getYoutubeTexts, writeYoutubeTexts } from "@/lib/pms/youtube.functions";
import {
  YT_LANGS,
  YT_LANG_NAMES,
  youtubeId,
  ytDescription,
  ytPlaylist,
  ytTags,
  type YtLang,
} from "@/lib/youtube";

const LANG_KEY = "pms.youtube.lang";

/**
 * PMS → pand: everything to upload the home's video by hand in YouTube Studio, per language,
 * with a copy button per field. Claude writes title, opening sentences and tags once per home
 * (button to write again); figures, link, contact and playlist come from the PMS itself.
 */
export function YoutubePanel({
  propertyId,
  canEdit,
  videoUrl,
}: {
  propertyId: number;
  canEdit: boolean;
  videoUrl: string | null;
}) {
  const qc = useQueryClient();
  const fetchTexts = useServerFn(getYoutubeTexts);
  const write = useServerFn(writeYoutubeTexts);
  const [lang, setLang] = useState<YtLang>("nl");
  useEffect(() => {
    try {
      const saved = localStorage.getItem(LANG_KEY) as YtLang | null;
      if (saved && YT_LANGS.includes(saved)) setLang(saved);
    } catch {
      // Not remembered: Dutch.
    }
  }, []);
  const chooseLang = (l: YtLang) => {
    setLang(l);
    try {
      localStorage.setItem(LANG_KEY, l);
    } catch {
      // Not remembered.
    }
  };

  const key = ["pms", "youtube", propertyId];
  const data = useQuery({
    queryKey: key,
    queryFn: () => fetchTexts({ data: { propertyId } }),
    staleTime: 5 * 60_000,
  });
  const generate = useMutation({
    mutationFn: () => write({ data: { propertyId } }),
    onSuccess: (next) => qc.setQueryData(key, next),
  });

  const yt = youtubeId(videoUrl);
  const drive = !yt && /drive\.google\.com/.test(videoUrl ?? "");
  const d = data.data;
  const texts = d?.texts[lang];
  const facts = d?.facts;

  return (
    <section className="border border-line bg-white p-5" aria-labelledby="yt-title">
      <div className="flex items-center justify-between gap-3">
        <h2 id="yt-title" className="flex items-center gap-2 text-sm font-semibold">
          <Youtube className="size-4 text-[#c4302b]" /> YouTube
        </h2>
        <label className="text-xs text-muted-foreground">
          <span className="sr-only">Taal</span>
          <select
            value={lang}
            onChange={(e) => chooseLang(e.target.value as YtLang)}
            className="border border-line bg-white px-2 py-1 text-xs text-ink"
          >
            {YT_LANGS.map((l) => (
              <option key={l} value={l}>
                {YT_LANG_NAMES[l]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className="mt-3 text-xs">
        {yt ? (
          <span className="text-[#2e7d4f]">
            ✓ YouTube-video gekoppeld ({yt.shorts ? "Short, staand" : "video"}).
          </span>
        ) : drive ? (
          <span className="text-[#b26a00]">
            Video-URL is nog een Google Drive-link. Upload de video op YouTube en plak die link in
            Video-URL.
          </span>
        ) : (
          <span className="text-muted-foreground">Nog geen video. Volg de stappen hieronder.</span>
        )}
      </p>

      <ol className="mt-3 list-decimal space-y-0.5 pl-4 text-xs text-muted-foreground">
        <li>Download de video</li>
        <li>studio.youtube.com → Maken → Video's uploaden</li>
        <li>Kopieer titel, beschrijving en tags</li>
        <li>Kies de afspeellijst</li>
        <li>Kopieer de YouTube-link en plak ze in Video-URL (tab Algemeen)</li>
      </ol>

      {data.isLoading && <p className="mt-4 text-xs text-muted-foreground">Laden…</p>}
      {data.error && <p className="mt-4 text-xs text-destructive">{String(data.error.message)}</p>}

      {d && !texts && (
        <div className="mt-4 border-t border-line pt-4">
          <p className="text-xs text-muted-foreground">
            Nog geen YouTube-teksten voor dit pand. Claude schrijft ze één keer, in zes talen;
            prijzen en cijfers komen uit het PMS.
          </p>
          {canEdit && (
            <Button
              className="mt-3"
              onClick={() => generate.mutate()}
              disabled={generate.isPending || !d.canWrite}
            >
              <Sparkles className="size-4" />
              {generate.isPending
                ? "Claude schrijft… (± 30 s)"
                : "Laat Claude de teksten schrijven"}
            </Button>
          )}
          {!d.canWrite && (
            <p className="mt-2 text-xs text-[#b26a00]">
              Claude is nog niet gekoppeld: voeg het geheim ANTHROPIC_API_KEY toe in AI Studio →
              Secrets.
            </p>
          )}
        </div>
      )}

      {d && texts && facts && (
        <div className="mt-4 space-y-4 border-t border-line pt-4">
          <Field
            label={`Titel (${texts.title.length}/100)`}
            value={texts.title}
            warn={texts.title.length > 100}
          />
          <Field label="Beschrijving" value={ytDescription(lang, facts, texts)} multiline />
          <Field label="Tags" value={ytTags(texts)} multiline />
          <Field label="Afspeellijst" value={ytPlaylist(facts)} />
          <div>
            <div className="label text-muted-foreground">Zichtbaarheid</div>
            <p className="mt-1 text-xs">
              <strong>Openbaar</strong> voor de beste vindbaarheid op YouTube en Google.{" "}
              <strong>Niet vermeld</strong> als de video alleen op de website mag staan.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>Geschreven door Claude op {formatDate(texts.generated_at)}</span>
            {canEdit && (
              <button
                type="button"
                className="inline-flex items-center gap-1 underline underline-offset-4 hover:text-ink disabled:opacity-50"
                disabled={generate.isPending || !d.canWrite}
                onClick={() => {
                  if (
                    window.confirm(
                      "De YouTube-teksten in alle zes talen opnieuw laten schrijven door Claude? De huidige teksten worden vervangen.",
                    )
                  )
                    generate.mutate();
                }}
              >
                <RefreshCw className={`size-3 ${generate.isPending ? "animate-spin" : ""}`} />
                {generate.isPending ? "Claude schrijft…" : "Opnieuw schrijven"}
              </button>
            )}
          </div>
        </div>
      )}
      {generate.error && (
        <p className="mt-3 text-xs text-destructive">{String(generate.error.message)}</p>
      )}
    </section>
  );
}

function Field({
  label,
  value,
  multiline,
  warn,
}: {
  label: string;
  value: string;
  multiline?: boolean;
  warn?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      window.prompt("Kopieer met Ctrl+C / Cmd+C:", value);
    }
  };
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <span className={`label ${warn ? "text-destructive" : "text-muted-foreground"}`}>
          {label}
        </span>
        <button
          type="button"
          onClick={() => void copy()}
          className="inline-flex items-center gap-1 text-xs text-gold-ink hover:text-ink"
          aria-label={`${label} kopiëren`}
        >
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          {copied ? "Gekopieerd" : "Kopieer"}
        </button>
      </div>
      {multiline ? (
        <pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap break-words border border-line bg-paper p-2 font-sans text-xs leading-relaxed">
          {value}
        </pre>
      ) : (
        <p className="mt-1 border border-line bg-paper p-2 text-sm">{value}</p>
      )}
    </div>
  );
}

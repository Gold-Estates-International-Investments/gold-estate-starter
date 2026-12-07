import { useI18n } from "@/i18n";
import { personPath, teamMember } from "@/lib/people";

/** "By Nicolas Devriendt, Sales Manager Spain" with photo, linking to the team page. */
export function Byline({ author }: { author: string | null | undefined }) {
  const { t, locale } = useI18n();
  const m = teamMember(author);
  if (!m) return null;
  return (
    <a className="byline" href={personPath(locale.code, m)} rel="author">
      <img src={m.photo} alt="" width={40} height={40} loading="lazy" decoding="async" />
      <span>
        {t.team.by} <strong>{m.name}</strong>
        <span className="byline-role">{t.team.roles[m.id]}</span>
      </span>
    </a>
  );
}

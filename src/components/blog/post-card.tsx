import { Icon } from "@/components/icons";
import { cardPhoto } from "@/lib/photo";
import { postLocale, postPath, postText, type BlogPost } from "@/data/blog";
import { getLocale, useI18n } from "@/i18n";

/** Month and year in the visitor's language, e.g. "maart 2024". */
export function usePostDate() {
  const { locale } = useI18n();
  return (iso: string) =>
    new Intl.DateTimeFormat(locale.intl, { month: "long", year: "numeric" }).format(
      new Date(`${iso}T12:00:00`),
    );
}

/**
 * One article card. `variant` sets the layout: "lead" (large), "row" (image beside the text)
 * or "grid" (default card in the blog overview).
 */
export function PostCard({
  post,
  variant = "grid",
  showDate = false,
}: {
  post: BlogPost;
  variant?: "lead" | "row" | "grid";
  showDate?: boolean;
}) {
  const { t, locale } = useI18n();
  const formatDate = usePostDate();
  const text = postText(post, locale.code);
  const lang = postLocale(post, locale.code);
  return (
    <article className={`post post-${variant}`}>
      <a className="post-link" href={postPath(locale.code, post)}>
        <div className="post-media">
          <img {...cardPhoto(post.image)} alt="" loading="lazy" decoding="async" />
        </div>
        <div className="post-body">
          <p className="post-meta">
            <span className="label">{t.journal.topics[post.topic]}</span>
            {showDate && (
              <time dateTime={post.date}>
                {post.updated ? `${t.journal.updated} ` : ""}
                {formatDate(post.date)}
              </time>
            )}
          </p>
          <div lang={lang === locale.code ? undefined : getLocale(lang).htmlLang}>
            <h3>{text.title}</h3>
            <p className="post-excerpt">{text.excerpt}</p>
          </div>
          <span className="post-more">
            {t.journal.read} <Icon name="arrow" />
          </span>
        </div>
      </a>
    </article>
  );
}

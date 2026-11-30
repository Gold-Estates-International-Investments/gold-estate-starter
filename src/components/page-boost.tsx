import type { PageBoost } from "@/lib/page-boost.server";

/**
 * The approved "Top 3" addition of a page (PMS → SEO & Content → Top 3, db/pms/081): a section
 * with the answers searchers look for, a short FAQ (also as FAQPage data for Google) and
 * links to related pages. Shown under the page's own content, above the footer.
 */
export function PageBoostBlock({ boost }: { boost: PageBoost | null }) {
  if (!boost || (!boost.paragraphs.length && !boost.faq.length)) return null;
  const ld = boost.faq.length
    ? {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: boost.faq.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      }
    : null;
  return (
    <section className="page-boost wrap" aria-labelledby="page-boost-title">
      <div className="page-boost-inner">
        {boost.heading && <h2 id="page-boost-title">{boost.heading}</h2>}
        {boost.paragraphs.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
        {boost.faq.length > 0 && (
          <dl className="page-boost-faq">
            {boost.faq.map((f, i) => (
              <div key={i}>
                <dt>{f.q}</dt>
                <dd>{f.a}</dd>
              </div>
            ))}
          </dl>
        )}
        {boost.links.length > 0 && (
          <ul className="page-boost-links">
            {boost.links.map((l) => (
              <li key={l.href}>
                <a href={l.href}>{l.label}</a>
              </li>
            ))}
          </ul>
        )}
      </div>
      {ld && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }}
        />
      )}
    </section>
  );
}

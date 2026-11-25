/** Privacy and cookie policy page (texts: src/content/legal/privacy.ts). */
import { PRIVACY } from "@/content/legal/privacy";
import { getLocale, privacyPath, useI18n, type Locale } from "@/i18n";
import { openConsentSettings } from "@/lib/consent";
import { languageLinks, shareMeta } from "@/lib/seo";

const textFor = (code: Locale) => PRIVACY[code === "nl-be" ? "nl" : code === "fr-be" ? "fr" : code];

export function privacyHead(code: Locale) {
  const p = textFor(code);
  const title = `${p.title} | Gold Estates`;
  return {
    meta: [
      { title },
      { name: "description", content: p.intro },
      ...shareMeta({ code, title, description: p.intro, path: privacyPath(code) }),
    ],
    links: languageLinks(code, privacyPath),
  };
}

export function PrivacyView() {
  const { t, locale } = useI18n();
  const p = textFor(locale.code);
  return (
    <main id="top" className="legal-page wrap" lang={getLocale(locale.code).htmlLang}>
      <header className="legal-head">
        <h1>{p.title}</h1>
        <p className="listings-intro">{p.intro}</p>
        <p className="legal-updated">{p.updated}</p>
      </header>
      {p.sections.map((s, i) => (
        <section key={s.h} className="legal-block legal-prose" id={i === 7 ? "cookies" : undefined}>
          <h2>{s.h}</h2>
          <div dangerouslySetInnerHTML={{ __html: s.html }} />
          {i === 7 && (
            <>
              <div className="legal-table-wrap">
                <table className="legal-table">
                  <thead>
                    <tr>
                      {p.cookieHead.map((h) => (
                        <th key={h} scope="col">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {p.cookies.map((row) => (
                      <tr key={row[0]}>
                        {row.map((c, j) =>
                          j === 0 ? (
                            <th key={j} scope="row">
                              {c}
                            </th>
                          ) : (
                            <td key={j}>{c}</td>
                          ),
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button type="button" className="btn btn-line" onClick={openConsentSettings}>
                {t.legal.cookieButton}
              </button>
            </>
          )}
        </section>
      ))}
    </main>
  );
}

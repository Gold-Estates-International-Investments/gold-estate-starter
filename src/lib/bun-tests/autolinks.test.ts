// @ts-nocheck
import { describe, expect, test } from "bun:test";
import { addLinks, cleanTargets } from "../autolinks";

const T = cleanTargets([
  { term: "Calpe", path: "/nl/regios/cbn/calpe" },
  { term: "Jávea", path: "/nl/regios/cbn/javea" },
  { term: "Costa Blanca Noord", path: "/nl/regios/cbn" },
  { term: "Marina", path: "/x/marina" },
  { term: "Moraira", path: "/a/moraira" },
  { term: "Moraira", path: "/b/moraira" },
  { term: "Altea", path: "/nl/regios/cbn/altea" },
  { term: "Denia", path: "/nl/regios/cbn/denia" },
  { term: "Benissa", path: "/nl/regios/cbn/benissa" },
]);

describe("internal links", () => {
  test("cleaning: no common words, no names for two pages, longest first", () => {
    const terms = T.map((t) => t.term);
    expect(terms).not.toContain("Marina");
    expect(terms).not.toContain("Moraira");
    expect(terms[0]).toBe("Costa Blanca Noord");
  });

  test("first occurrence only, one per paragraph, not in headings or links", () => {
    const html =
      '<h2>Calpe</h2><p>Wonen in Calpe of Jávea? Calpe is mooi.</p><p>Opnieuw Calpe en <a href="/x">Jávea</a>, ook Jávea.</p>';
    const out = addLinks(html, T).html;
    expect(out).toBe(
      '<h2>Calpe</h2><p>Wonen in <a href="/nl/regios/cbn/calpe">Calpe</a> of Jávea? Calpe is mooi.</p><p>Opnieuw Calpe en <a href="/x">Jávea</a>, ook <a href="/nl/regios/cbn/javea">Jávea</a>.</p>',
    );
  });

  test("no link to itself or to a page already linked; at most max", () => {
    const html =
      '<p>Calpe</p><p>Jávea</p><p>Altea</p><p>Denia</p><p>Benissa</p><p><a href="https://gold-estates.com/nl/regios/cbn/altea/">x</a></p>';
    const r = addLinks(html, T, { self: "/nl/regios/cbn/calpe", max: 2 });
    expect(r.added.map((a) => a.term)).toEqual(["Jávea", "Denia"]);
  });

  test("whole words only, also with accents", () => {
    const r = addLinks("<p>Calpenaars en Jáveaanse huizen, maar ook Costa Blanca Noord.</p>", T);
    expect(r.added.map((a) => a.term)).toEqual(["Costa Blanca Noord"]);
  });

  test("text outside paragraphs and inside captions stays as it is", () => {
    const html = "<div>Calpe</div><figure><img src=x><figcaption>Calpe</figcaption></figure>";
    expect(addLinks(html, T).html).toBe(html);
  });

  test("pillar terms match with other capitals and keep the reader's words", () => {
    const P = [{ term: "huis kopen in Spanje", path: "/nl/gidsen/huis-kopen", ci: true }];
    const r = addLinks("<p>Huis kopen in Spanje is eenvoudig.</p><p>huis kopen in spanje</p>", P);
    expect(r.html).toBe(
      '<p><a href="/nl/gidsen/huis-kopen">Huis kopen in Spanje</a> is eenvoudig.</p><p>huis kopen in spanje</p>',
    );
  });
});

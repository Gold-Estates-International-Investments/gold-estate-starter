// Fixed addresses of homes (db/pms/088): the reference and stored keywords, never the title.
// A rewritten title must never change a home's address. Run: npm run test:links
import { test } from "node:test";
import assert from "node:assert/strict";
import { propertyPath, referenceFromSlug, type UrlSlugs } from "@/i18n";
import { propertyHead } from "@/components/listings/property-page";
import { legacyTarget } from "@/lib/legacy-redirects";
import type { PropertyDetail } from "@/lib/listings.server";

const slugs: UrlSlugs = {
  nl: "nieuwbouw-appartement-estepona",
  "nl-be": "nieuwbouw-appartement-estepona",
  en: "new-build-apartment-estepona",
  fr: "appartement-neuf-estepona",
  "fr-be": "appartement-neuf-estepona",
  de: "neubau-wohnung-estepona",
  es: "apartamento-obra-nueva-estepona",
  pl: "nowy-apartament-estepona",
};

test("the address is the reference plus the stored keywords, in every language", () => {
  assert.equal(
    propertyPath("nl", "GE_APP_MALAG_I7683", slugs),
    "/nl/aanbod/ge-app-malag-i7683/nieuwbouw-appartement-estepona",
  );
  assert.equal(
    propertyPath("en", "GE_APP_MALAG_I7683", slugs),
    "/properties/ge-app-malag-i7683/new-build-apartment-estepona",
  );
  assert.equal(
    propertyPath("de", "GE_APP_MALAG_I7683", slugs),
    "/de/immobilien/ge-app-malag-i7683/neubau-wohnung-estepona",
  );
  assert.equal(
    propertyPath("fr-be", "GE_APP_MALAG_I7683", { fr: "appartement-neuf-estepona" }),
    "/fr-be/biens/ge-app-malag-i7683/appartement-neuf-estepona",
  );
});

test("a title is never turned into an address", () => {
  // A title (spaces, capitals) is refused: only the reference is used then (one 301 on the site).
  assert.equal(
    propertyPath("nl", "GE_APP_MALAG_I7683", "Zeezicht en een terras van 37 m²"),
    "/nl/aanbod/ge-app-malag-i7683",
  );
});

test("the page's canonical and hreflang do not change when the title is rewritten", () => {
  const home = (title: string) =>
    ({
      reference: "GE_APP_MALAG_I7683",
      titles: { nl: title, en: title, fr: title, de: title },
      text: { title, seo_title: title, seo_description: "x" },
      urlSlugs: slugs,
      images: [],
      price: 100000,
      province: "Málaga",
      town: "Estepona",
      region: "Costa del Sol",
    }) as unknown as PropertyDetail;
  for (const code of ["nl", "en", "fr", "de"] as const) {
    const before = JSON.stringify(
      propertyHead(code, home("Zeezicht en een terras in Estepona")).links,
    );
    const after = JSON.stringify(propertyHead(code, home("Vue sur le golfe et les plages")).links);
    assert.equal(after, before, `links changed for ${code}`);
    assert.match(before, /ge-app-malag-i7683\/[a-z-]+estepona/);
  }
});

test("every older address still names the same home", () => {
  for (const slug of [
    "ge-app-malag-i7683",
    "ge-app-malag-i7683-zeezicht-en-een-terras-van-37-m2-in-estepona",
    "ge-app-dubai-i16820-la-vie-en-bord-de-plage-sur-dubai-islands",
  ])
    assert.match(referenceFromSlug(slug) ?? "", /^GE_APP_(MALAG_I7683|DUBAI_I16820)$/);
});

test("old Mediaelx links go straight to the fixed address", async () => {
  const lookup = async () => ({
    reference: "GE_VIL_MALAG_I7471",
    town: null,
    region: null,
    slugs: { nl: "nieuwbouw-villa-ojen", de: "neubau-villa-ojen" },
  });
  assert.equal(
    await legacyTarget("/nl/woning/1042/villa/nieuwbouw/spanje/malaga/ojen/x/", lookup),
    "/nl/aanbod/ge-vil-malag-i7471/nieuwbouw-villa-ojen",
  );
  assert.equal(
    await legacyTarget("/de/eigentum/2715/villa/x/", lookup),
    "/de/immobilien/ge-vil-malag-i7471/neubau-villa-ojen",
  );
});

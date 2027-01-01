// The page behind the Instagram bio link. Run: npm run test:links
import { test } from "node:test";
import assert from "node:assert/strict";
import { bioPage, bioTitle, ownLink } from "@/lib/bio-page";

const LINK =
  "https://gold-estates.com/nl/gidsen/x?utm_source=instagram&utm_medium=social&utm_campaign=sp-in-g-1";
const post = { kind: "guide", title: "Zeker kopen op plan", link: LINK, image: null };

test("the title stops at the colon, unless little is left", () => {
  assert.equal(
    bioTitle("Zeker kopen op plan in Spanje: eigendom, licentie en meer"),
    "Zeker kopen op plan in Spanje",
  );
  assert.equal(
    bioTitle("Dubai South: de stad rond de luchthaven"),
    "Dubai South: de stad rond de luchthaven",
  );
});

test("posts keep their own campaign code and text is escaped", () => {
  const html = bioPage([{ ...post, title: '<script>"x"</script> & meer tekst' }]);
  assert.ok(html.includes("utm_campaign=sp-in-g-1"));
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(!html.includes("<script"));
  assert.ok(html.includes("Download de gratis gids"));
});

test("without posts the buttons are still there, and the page is not for Google", () => {
  const html = bioPage([]);
  assert.ok(!html.includes("Uit onze laatste posts"));
  for (const name of ["aanmelden", "aanbod", "projecten", "gidsen", "website"])
    assert.ok(html.includes(`utm_campaign=bio-${name}`), name);
  assert.ok(html.includes('content="noindex"'));
  assert.ok(!html.includes("undefined"));
});

test("only links to our own site", () => {
  assert.ok(ownLink(LINK));
  assert.ok(!ownLink("https://gold-estates.com.example.org/x"));
  assert.ok(!ownLink(null));
});

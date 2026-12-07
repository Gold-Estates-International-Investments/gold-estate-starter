// Links are never built from a missing value: no "/null" or "/undefined" in an address
// (visitors landed on /properties/null, /blog/null, /es/guias/null …). Run: npm run test:links
// (bun, because it resolves the "@/…" imports).
import { test } from "node:test";
import assert from "node:assert/strict";
import { guidePath, locales, projectPath, propertyPath, type Locale } from "@/i18n";
import { postPath, type BlogPost } from "@/data/blog";
import { partnerPath } from "@/lib/partner-paths";

const BAD = /\/(null|undefined|nan)(?:[/?#-]|$)/i;
const codes = locales.map((l) => l.code) as Locale[];
const missing = [null, undefined, "", "null", "undefined", " "] as unknown[];

test("property, guide, project and partner links never end in /null", () => {
  for (const c of codes)
    for (const v of missing) {
      for (const href of [
        propertyPath(c, v as string),
        propertyPath(c, v as string, null),
        guidePath(c, v as string),
        projectPath(c, v as string),
        partnerPath(c, v as string),
      ])
        assert.doesNotMatch(href, BAD);
    }
});

test("article links never end in /null", () => {
  for (const c of codes)
    for (const id of [null, undefined, Number.NaN]) {
      const post = { id, text: {} } as unknown as BlogPost;
      assert.doesNotMatch(postPath(c, post), BAD);
    }
});

test("a normal home gets its fixed address: reference / keywords", () => {
  assert.equal(
    propertyPath("nl", "GE_VIL_MALAG_I7471", { nl: "nieuwbouw-villa-ojen" }),
    "/nl/aanbod/ge-vil-malag-i7471/nieuwbouw-villa-ojen",
  );
});

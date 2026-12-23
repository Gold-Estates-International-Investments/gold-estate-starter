// Tests for the source of a lead (Facebook ad or YouTube link on the same page). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { leadTags, sourceName, withVisitSource } from "./lead-tags.ts";

const youtube = { utm_source: "youtube", utm_medium: "social", utm_campaign: "kanaal" };

test("a YouTube visit replaces an earlier Facebook visit in the journey", () => {
  const journey = {
    referrer: "facebook.com",
    utm_source: "facebook",
    utm_medium: "paid",
    utm_campaign: "vragenlijst_cbn",
    visits: "3",
  };
  const out = withVisitSource(journey, { ...youtube, referrer: "www.youtube.com" });
  assert.deepEqual(out, { ...youtube, referrer: "www.youtube.com", visits: "3" });
});

test("a visit without a campaign link keeps the first source", () => {
  const journey = { utm_source: "facebook", utm_campaign: "vragenlijst_cbn" };
  assert.equal(withVisitSource(journey, { referrer: "" }), journey);
});

test("without cookie consent there is no journey, but the source still goes along", () => {
  assert.equal(withVisitSource(undefined, youtube)?.utm_source, "youtube");
});

test("tags and names of YouTube", () => {
  const base = { form: "gids", language: "nl-be", interest: "es" };
  assert.ok(leadTags({ ...base, ...youtube }).includes("utm-source-youtube"));
  assert.ok(leadTags({ ...base, referrer: "www.youtube.com" }).includes("source-youtube"));
  assert.equal(sourceName("youtube"), "YouTube");
  assert.equal(sourceName("partnerx"), "partnerx");
  assert.equal(sourceName(undefined), "");
});

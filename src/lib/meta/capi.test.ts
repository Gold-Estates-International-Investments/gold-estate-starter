// Tests for lead attribution and the Conversions API events. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { attributionFromParams, fbcFromClick, isMetaTraffic } from "./attribution.ts";
import { buildEvent, isTooOld, mayBeSent, normPhone, sha256 } from "./capi.ts";

test("attribution from the PMS URL tags", () => {
  const q = new URLSearchParams(
    "utm_source=facebook&utm_medium=paid&utm_campaign=%5BPMS%5D%20350K&utm_id=120251920916900111&fb_adset_id=120251920916900222&fb_ad_id=120251920916900333&fbclid=IwAR0abc",
  );
  const a = attributionFromParams(q);
  assert.equal(a.meta_campaign_id, "120251920916900111");
  assert.equal(a.meta_adset_id, "120251920916900222");
  assert.equal(a.meta_ad_id, "120251920916900333");
  assert.equal(a.fbclid, "IwAR0abc");
  assert.equal(a.utm_campaign, "[PMS] 350K");
  assert.ok(isMetaTraffic(a));
});

test("unfilled placeholders and non-ids are ignored", () => {
  const a = attributionFromParams(
    new URLSearchParams(
      "utm_id={{campaign.id}}&fb_ad_id=abc&utm_content={{ad.name}}&utm_source=google",
    ),
  );
  assert.equal(a.meta_campaign_id, null);
  assert.equal(a.meta_ad_id, null);
  assert.equal(a.utm_content, null);
  assert.equal(isMetaTraffic(a), false);
});

test("fbc from a click id", () => {
  assert.equal(fbcFromClick("abc", 1700000000000), "fb.1.1700000000000.abc");
  assert.equal(fbcFromClick(null, 1), null);
});

test("phone normalisation", () => {
  assert.equal(normPhone("+32 470 12 34 56"), "32470123456");
  assert.equal(normPhone("0470 12 34 56", "BE"), "32470123456");
  assert.equal(normPhone("06 12345678", "nl"), "31612345678");
  assert.equal(normPhone("0032470123456"), "32470123456");
  assert.equal(normPhone("0470123456"), "0470123456");
  assert.equal(normPhone("123"), null);
  assert.equal(normPhone(""), null);
});

const lead = {
  id: 42,
  name: "Jan De Smet",
  email: " Jan@Example.BE ",
  phone: "+32 470 12 34 56",
  country: "BE",
  consent_at: "2026-12-01T10:00:00Z",
  is_test: false,
  fbc: "fb.1.1.abc",
};

test("only leads with consent, never tests", () => {
  assert.equal(mayBeSent(lead), true);
  assert.equal(mayBeSent({ ...lead, consent_at: null }), false);
  assert.equal(mayBeSent({ ...lead, is_test: true }), false);
  return assert.rejects(buildEvent({ ...lead, consent_at: null }, "QualifiedLead", new Date()));
});

test("Meta form leads without consent go with the Meta lead ID only", async () => {
  const form = {
    ...lead,
    consent_at: null,
    lead_source: "meta_form",
    meta_leadgen_id: "987654321",
  };
  assert.equal(mayBeSent(form), true);
  assert.equal(mayBeSent({ ...form, meta_leadgen_id: null }), false);
  assert.equal(mayBeSent({ ...form, lead_source: "website" }), false);
  assert.equal(mayBeSent({ ...form, is_test: true }), false);
  const e = await buildEvent(form, "QualifiedLead", new Date("2026-12-02T10:00:00Z"));
  assert.deepEqual(e["user_data"], { lead_id: "987654321" });
  assert.equal(e["event_id"], "pms-lead-42-QualifiedLead");
});

test("a Meta form lead that gave consent keeps its hashed details", async () => {
  const e = await buildEvent(
    { ...lead, lead_source: "meta_form", meta_leadgen_id: "987654321" },
    "QualifiedLead",
    new Date("2026-12-02T10:00:00Z"),
  );
  const user = e["user_data"] as Record<string, unknown>;
  assert.equal(user["lead_id"], "987654321");
  assert.deepEqual(user["em"], [await sha256("jan@example.be")]);
});

test("events are hashed, deduplicated and never contain plain personal data", async () => {
  const e = await buildEvent(lead, "Purchase", new Date("2026-12-02T10:00:00Z"), { value: 350000 });
  const json = JSON.stringify(e);
  assert.ok(!json.toLowerCase().includes("jan@example.be"));
  assert.ok(!json.includes("470"));
  assert.ok(!json.toLowerCase().includes("smet"));
  const user = e["user_data"] as Record<string, string[]>;
  assert.deepEqual(user["em"], [await sha256("jan@example.be")]);
  assert.deepEqual(user["ph"], [await sha256("32470123456")]);
  assert.deepEqual(user["fn"], [await sha256("jan")]);
  assert.deepEqual(user["ln"], [await sha256("desmet")]);
  assert.equal(e["event_id"], "pms-lead-42-Purchase");
  assert.equal(e["action_source"], "system_generated");
  assert.deepEqual((e["custom_data"] as Record<string, unknown>)["value"], 350000);
});

test("events older than 7 days are too old", () => {
  const now = new Date("2026-12-10T00:00:00Z");
  assert.equal(isTooOld(new Date("2026-12-01T00:00:00Z"), now), true);
  assert.equal(isTooOld(new Date("2026-12-05T00:00:00Z"), now), false);
});

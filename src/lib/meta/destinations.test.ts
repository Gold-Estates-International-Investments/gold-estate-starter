// Tests for the three ad destinations (website, Meta form, WhatsApp). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { destinationSpec, referenceFromGreeting, whatsappGreeting } from "./destinations.ts";
import { housingTargeting, validateAdSetCreate } from "./rules.ts";

const base = { pageId: "984326594756154", datasetId: "1045833471745308", link: "https://x/y" };
const pms = { id: "1", name: "[PMS] 350K - Appartementen - Estepona - Malaga" };

test("website and form keep their settings", () => {
  assert.equal(
    destinationSpec({ ...base, destination: "website" }).adset.destination_type,
    "WEBSITE",
  );
  const form = destinationSpec({ ...base, destination: "form", leadFormId: "123456789" });
  assert.equal(form.adset.optimization_goal, "LEAD_GENERATION");
  assert.throws(() => destinationSpec({ ...base, destination: "form" }));
});

test("whatsapp: chat destination, WhatsApp button, greeting with the reference", () => {
  const text = whatsappGreeting("GE_APP_MALAG_I8123", "Estepona");
  const s = destinationSpec({ ...base, destination: "whatsapp", whatsappText: text });
  assert.equal(s.adset.destination_type, "WHATSAPP");
  assert.equal(s.adset.optimization_goal, "CONVERSATIONS");
  assert.deepEqual(s.adset.promoted_object, { page_id: base.pageId });
  assert.equal(s.callToAction.type, "WHATSAPP_MESSAGE");
  assert.ok(JSON.stringify(s.extraCreative).includes("GE_APP_MALAG_I8123"));
  assert.throws(() => destinationSpec({ ...base, destination: "whatsapp", whatsappText: "" }));
});

test("the housing rules still apply to a WhatsApp ad set", () => {
  const s = destinationSpec({ ...base, destination: "whatsapp", whatsappText: "Hallo, info aub" });
  const adset = {
    name: `${pms.name} - BE+NL`,
    status: "PAUSED",
    daily_budget: 2500,
    targeting: housingTargeting(),
    ...s.adset,
  };
  assert.doesNotThrow(() => validateAdSetCreate(adset, pms));
  assert.throws(() => validateAdSetCreate({ ...adset, daily_budget: 6000 }, pms));
  assert.throws(() => validateAdSetCreate({ ...adset, status: "ACTIVE" }, pms));
  assert.throws(() =>
    validateAdSetCreate({ ...adset, targeting: { ...housingTargeting(), genders: [2] } }, pms),
  );
});

test("the reference is read back from the greeting", () => {
  assert.equal(
    referenceFromGreeting(whatsappGreeting("GE_APP_MALAG_I8123", "Estepona")),
    "GE_APP_MALAG_I8123",
  );
  assert.equal(referenceFromGreeting(whatsappGreeting("GE-ICO_2 - 5.07")), "GE-ICO_2 - 5.07");
  assert.equal(referenceFromGreeting("Hallo, ik wil info"), null);
});

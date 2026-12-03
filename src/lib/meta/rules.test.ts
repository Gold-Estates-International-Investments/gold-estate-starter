// Tests for the hard Meta rules (docs/meta-ads.md §2). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_DAILY_BUDGET_CENTS,
  MetaRuleError,
  assertCanModifyCampaign,
  campaignName,
  canModifyCampaign,
  euroToCents,
  housingTargeting,
  isManagedName,
  priceLabel,
  typePlural,
  validateAdCreate,
  validateAdSetCreate,
  validateCampaignCreate,
  validateHousingTargeting,
  validateUpdate,
} from "./rules.ts";

const pms = { id: "120000000000000001", name: "[PMS] 350K - Appartementen - Estepona - Malaga" };
const bdt = { id: "120000000000000002", name: "[PMS-BDT] Test" };
const foreign = { id: "120000000000000003", name: "GE | Leads | BE" };
const protectedCampaign = { id: "120251920916900389", name: "[PMS] renamed by someone" };

const goodCampaign = () => ({
  name: "[PMS] 350K - Appartementen - Estepona - Malaga",
  objective: "OUTCOME_LEADS",
  status: "PAUSED",
  special_ad_categories: ["HOUSING"],
  special_ad_category_country: ["BE", "NL"],
});
const goodAdSet = () => ({
  name: "[PMS] 350K - Appartementen - Estepona - Malaga - BE+NL",
  status: "PAUSED",
  daily_budget: 2500,
  targeting: housingTargeting(),
});

const rejects = (fn: () => void, pattern?: RegExp) =>
  assert.throws(
    fn,
    (err: unknown) => err instanceof MetaRuleError && (!pattern || pattern.test(err.message)),
  );

test("names: [PMS] and [PMS-BDT] are managed, everything else read-only", () => {
  assert.equal(isManagedName("[PMS] x"), true);
  assert.equal(isManagedName("[PMS-BDT] x"), true);
  assert.equal(isManagedName("GE | Leads"), false);
  assert.equal(isManagedName(" [PMS] leading space"), false);
  assert.equal(isManagedName("[pms] lower"), false);
  assert.equal(isManagedName(null), false);
  assert.equal(canModifyCampaign(pms), true);
  assert.equal(canModifyCampaign(bdt), true);
  assert.equal(canModifyCampaign(foreign), false);
});

test("campaign 120251920916900389 is never modifiable, whatever its name", () => {
  assert.equal(canModifyCampaign(protectedCampaign), false);
  rejects(() => assertCanModifyCampaign(protectedCampaign), /beschermd/);
  rejects(() => validateUpdate({ status: "PAUSED" }, protectedCampaign));
  rejects(() => validateAdSetCreate(goodAdSet(), protectedCampaign));
  rejects(() => validateAdCreate({ name: "[PMS] ad", status: "PAUSED" }, protectedCampaign));
});

test("other campaigns are read-only", () => {
  rejects(() => validateUpdate({ status: "PAUSED" }, foreign), /alleen-lezen/);
  rejects(() => validateAdSetCreate(goodAdSet(), foreign));
  assert.doesNotThrow(() => validateUpdate({ status: "PAUSED" }, pms));
  assert.doesNotThrow(() => validateUpdate({ daily_budget: 5000 }, bdt));
});

test("a valid campaign draft passes", () => {
  assert.doesNotThrow(() => validateCampaignCreate(goodCampaign()));
  assert.doesNotThrow(() =>
    validateCampaignCreate({
      ...goodCampaign(),
      special_ad_categories: '["HOUSING"]',
      special_ad_category_country: '["NL","BE"]',
    }),
  );
});

test("new names must start with '[PMS] '", () => {
  rejects(() => validateCampaignCreate({ ...goodCampaign(), name: "350K Estepona" }), /\[PMS\]/);
  rejects(() => validateCampaignCreate({ ...goodCampaign(), name: "[PMS]350K" }));
  rejects(() => validateCampaignCreate({ ...goodCampaign(), name: "[PMS-BDT] new" }));
  rejects(() => validateCampaignCreate({ ...goodCampaign(), name: "[PMS] " }));
  rejects(() => validateUpdate({ name: "Renamed" }, pms), /\[PMS\]/);
});

test("always created PAUSED; never activated", () => {
  rejects(() => validateCampaignCreate({ ...goodCampaign(), status: "ACTIVE" }));
  rejects(() => validateCampaignCreate({ ...goodCampaign(), status: undefined }));
  rejects(() => validateAdSetCreate({ ...goodAdSet(), status: "ACTIVE" }, pms));
  rejects(() => validateAdCreate({ name: "[PMS] ad", status: "ACTIVE" }, pms));
  rejects(() => validateUpdate({ status: "ACTIVE" }, pms), /nooit/);
  rejects(() => validateUpdate({ configured_status: "ACTIVE" }, pms));
  rejects(() => validateCampaignCreate({ ...goodCampaign(), configured_status: "ACTIVE" }));
});

test("max € 50 per day per campaign or ad set", () => {
  assert.equal(MAX_DAILY_BUDGET_CENTS, 5000);
  assert.doesNotThrow(() => validateAdSetCreate({ ...goodAdSet(), daily_budget: 5000 }, pms));
  rejects(() => validateAdSetCreate({ ...goodAdSet(), daily_budget: 5001 }, pms), /€ 50/);
  rejects(() => validateAdSetCreate({ ...goodAdSet(), daily_budget: "9000" }, pms));
  rejects(() => validateCampaignCreate({ ...goodCampaign(), daily_budget: 10000 }));
  rejects(() => validateCampaignCreate({ ...goodCampaign(), lifetime_budget: 1000 }));
  rejects(() => validateUpdate({ daily_budget: 6000 }, pms));
  rejects(() => validateAdSetCreate({ ...goodAdSet(), daily_budget: 12.5 }, pms));
  rejects(() => validateAdSetCreate({ ...goodAdSet(), daily_budget: undefined }, pms));
  assert.equal(euroToCents(50), 5000);
  assert.equal(euroToCents(12.5), 1250);
  rejects(() => euroToCents(50.01));
});

test("housing category with BE and NL, objective OUTCOME_LEADS", () => {
  rejects(() => validateCampaignCreate({ ...goodCampaign(), special_ad_categories: [] }));
  rejects(() => validateCampaignCreate({ ...goodCampaign(), special_ad_categories: ["CREDIT"] }));
  rejects(() =>
    validateCampaignCreate({ ...goodCampaign(), special_ad_categories: ["HOUSING", "CREDIT"] }),
  );
  rejects(() => validateCampaignCreate({ ...goodCampaign(), special_ad_category_country: ["BE"] }));
  rejects(() =>
    validateCampaignCreate({ ...goodCampaign(), special_ad_category_country: ["BE", "NL", "FR"] }),
  );
  rejects(() => validateCampaignCreate({ ...goodCampaign(), objective: "OUTCOME_TRAFFIC" }));
});

test("housing targeting: 18–65+, all genders, no postcodes, exclusions or lookalikes", () => {
  const t = housingTargeting();
  assert.doesNotThrow(() => validateHousingTargeting(t));
  assert.doesNotThrow(() => validateHousingTargeting(JSON.stringify(t)));
  rejects(() => validateHousingTargeting({ ...t, age_min: 25 }), /18/);
  rejects(() => validateHousingTargeting({ ...t, age_max: 55 }), /65/);
  rejects(() => validateHousingTargeting({ ...t, genders: [1] }), /genders/);
  rejects(() =>
    validateHousingTargeting({
      ...t,
      geo_locations: { countries: ["BE"], zips: [{ key: "BE:9000" }] },
    }),
  );
  rejects(() =>
    validateHousingTargeting({
      ...t,
      geo_locations: { countries: ["BE"], cities: [{ key: "1", radius: 10 }] },
    }),
  );
  rejects(() => validateHousingTargeting({ ...t, excluded_geo_locations: { countries: ["NL"] } }));
  rejects(() => validateHousingTargeting({ ...t, custom_audiences: [{ id: "1" }] }));
  rejects(() => validateHousingTargeting({ ...t, excluded_custom_audiences: [{ id: "1" }] }));
  rejects(() => validateHousingTargeting({ ...t, flexible_spec: [{ interests: [] }] }));
  rejects(() => validateHousingTargeting({ ...t, exclusions: {} }));
  rejects(() => validateHousingTargeting({ ...t, geo_locations: { countries: ["FR"] } }));
  rejects(() =>
    validateHousingTargeting({ ...t, targeting_automation: { advantage_audience: 1 } }),
  );
  rejects(() => validateHousingTargeting(undefined));
});

test("campaign names follow the house pattern", () => {
  assert.equal(
    campaignName({
      price: 350000,
      typePlural: "Appartementen",
      town: "Estepona",
      province: "Málaga",
    }),
    "[PMS] 350K - Appartementen - Estepona - Malaga",
  );
  assert.equal(priceLabel(1_250_000), "1,3M");
  assert.equal(priceLabel(null), "Prijs op aanvraag");
  const n = campaignName({
    price: 95000,
    typePlural: "[Villa's]",
    town: null,
    province: "Alicante",
  });
  assert.equal(n, "[PMS] 95K - Villa's - Alicante");
  assert.ok(isManagedName(n));
  assert.equal(typePlural("Apartment"), "Appartementen");
  assert.equal(typePlural("Penthouse apartment"), "Penthouses");
  assert.equal(typePlural(null), "Woningen");
});

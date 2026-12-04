// Tests for reading GOAT contacts and mapping stages to milestones. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { milestoneOf, parseGoatContacts } from "./goat-sync.server.ts";

test("GOAT answers in several shapes are read", () => {
  const row = {
    id: 7,
    email: "A@B.be",
    phone: "+32 470 12 34 56",
    stage: "Won",
    deal_value: "350000",
  };
  for (const body of [[row], { data: [row] }, { leads: [row] }, [{ json: row }]]) {
    const [c] = parseGoatContacts(body);
    assert.equal(c?.id, "7");
    assert.equal(c?.email, "a@b.be");
    assert.equal(c?.phone8, "70123456");
    assert.equal(c?.stage, "Won");
    assert.equal(c?.value, 350000);
  }
  assert.deepEqual(parseGoatContacts(null), []);
  assert.deepEqual(parseGoatContacts({ message: "error" }), []);
});

test("the real GOAT shape: contacts with pipeline and stage", () => {
  const [c] = parseGoatContacts({
    success: true,
    total_leads: 1,
    contacts: [
      { id: "x1", email: "a@b.be", phone: "0470123456", pipeline: "Intake", stage: "Follow up" },
    ],
  });
  assert.equal(c?.stage, "Follow up");
  assert.equal(c?.status, "Intake");
  const lists = {
    qualified: ["intake", "intake booked"],
    viewing: ["trip booked"],
    sale: ["sold"],
  };
  assert.equal(milestoneOf(c!, lists), "qualified");
});

test("no configured stages: no milestone (no guessing)", () => {
  const empty = { qualified: [], viewing: [], sale: [] };
  assert.equal(milestoneOf({ stage: "Won", status: null }, empty), null);
});

test("configured stages map to milestones, sale first", () => {
  const lists = {
    qualified: ["qualified"],
    viewing: ["viewing planned"],
    sale: ["won", "reservation"],
  };
  assert.equal(milestoneOf({ stage: "Qualified", status: null }, lists), "qualified");
  assert.equal(milestoneOf({ stage: "Viewing Planned", status: null }, lists), "viewing");
  assert.equal(milestoneOf({ stage: "Viewing Planned", status: "Won" }, lists), "sale");
  assert.equal(milestoneOf({ stage: "New Leads", status: "Active" }, lists), null);
});

test("built-in GOAT stages: hot lead and intake qualify, infotrip is a viewing, sold a sale", () => {
  const m = (pipeline: string, stage: string) => milestoneOf({ stage, status: pipeline });
  assert.equal(m("Call", "Hot Leads"), "qualified");
  assert.equal(m("Intake", "Intake Booked"), "qualified");
  assert.equal(m("Intake", "Follow up"), "qualified");
  assert.equal(m("Infotrip", "Trip booked"), "viewing");
  assert.equal(m("Infotrip", "Follow Up"), "viewing");
  assert.equal(m("Infotrip", "Sold"), "sale");
  assert.equal(m("Call", "Follow Up"), null);
  assert.equal(m("Call", "Call Attempts"), null);
  assert.equal(m("Call", "Rustperiode"), null);
  assert.equal(m("Call", "Extra Leads"), null);
});

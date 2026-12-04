// Tests for phone numbers in E.164. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { toE164 } from "./phone-e164.ts";

test("numbers with a country code stay the same, without spaces", () => {
  assert.equal(toE164("+34 605 90 08 09"), "+34605900809");
  assert.equal(toE164("0032 470 12 34 56"), "+32470123456");
  assert.equal(toE164("34605900809"), "+34605900809");
});

test("a Spanish number typed without country code", () => {
  assert.equal(toE164("605900809", { country: "BE", language: "nl-be" }), "+34605900809");
  assert.equal(toE164("605 900 809", { language: "nl" }), "+34605900809");
});

test("national numbers with a trunk 0 get the visitor's country", () => {
  assert.equal(toE164("0470 12 34 56", { country: "BE" }), "+32470123456");
  assert.equal(toE164("06 12345678", { country: "NL" }), "+31612345678");
  assert.equal(toE164("06 12345678", { language: "nl" }), "+31612345678");
  assert.equal(toE164("0470123456", { language: "en" }), "+32470123456");
  assert.equal(toE164("0501234567", { country: "AE" }), "+971501234567");
});

test("mobile numbers without their 0", () => {
  assert.equal(toE164("470123456", { country: "BE" }), "+32470123456");
  assert.equal(toE164("612345678", { country: "NL" }), "+31612345678");
  assert.equal(toE164("512345678", { language: "pl" }), "+48512345678");
});

test("empty and unplaceable numbers", () => {
  assert.equal(toE164(""), "");
  assert.equal(toE164("12345"), "12345");
});

// Tests for phone numbers in E.164. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { isImpossiblePhone, phoneForCrm, placePhone, toE164 } from "./phone-e164.ts";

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

const sure = (phone: string, hint = {}) => {
  const r = placePhone(phone, hint);
  assert.equal(r.sure, true, `${phone} should be recognised`);
  return r.phone;
};
const asks = (phone: string, hint = {}) => assert.equal(placePhone(phone, hint).sure, false, phone);

test("a Romanian number, with every way to type it", () => {
  for (const typed of [
    "40712345678",
    "0712345678",
    "712345678",
    "+40 712 345 678",
    "0040712345678",
  ])
    assert.equal(sure(typed, { country: "RO", language: "en" }), "+40712345678");
  // The country code is recognised from digits and length, wherever the visitor is.
  for (const country of ["BE", "NL", "ES", undefined])
    assert.equal(sure("40712345678", { country }), "+40712345678");
});

test("every European country: with and without its country code", () => {
  const samples: Array<[string, string, string]> = [
    ["PT", "912345678", "+351912345678"],
    ["IT", "3123456789", "+393123456789"],
    ["IT", "0612345678", "+390612345678"],
    ["GR", "6912345678", "+306912345678"],
    ["HU", "06201234567", "+36201234567"],
    ["LT", "861234567", "+37061234567"],
    ["SE", "0701234567", "+46701234567"],
    ["DK", "20123456", "+4520123456"],
    ["GB", "07400123456", "+447400123456"],
    ["IE", "0850123456", "+353850123456"],
    ["CZ", "601123456", "+420601123456"],
    ["CH", "0781234567", "+41781234567"],
    ["AT", "0664123456", "+43664123456"],
    ["DE", "015123456789", "+4915123456789"],
    ["FR", "0612345678", "+33612345678"],
  ];
  for (const [country, typed, e164] of samples) {
    assert.equal(sure(typed, { country, language: "en" }), e164);
    assert.equal(sure(e164.slice(1), { country }), e164);
  }
});

test("a 0 after the country code is dropped, except in Italy", () => {
  assert.equal(sure("+31 (0)6 12345678"), "+31612345678");
  assert.equal(sure("0032 0470 12 34 56"), "+32470123456");
  assert.equal(sure("+39 06 1234 5678"), "+390612345678");
});

test("a Belgian or Dutch mobile number typed abroad", () => {
  assert.equal(sure("0470123456", { country: "ES", language: "nl" }), "+32470123456");
  assert.equal(sure("0612345678", { country: "BE", language: "nl-be" }), "+31612345678");
});

test("the form asks for the country code when digits, length and visitor do not settle it", () => {
  asks("0712345678", { country: "BE", language: "en" });
  asks("3051234567", { country: "US", language: "en" });
  asks("212612345678", { country: "BE" });
  asks("+32 40712345678");
  asks("12345678", { language: "en" });
  // A country outside our list, typed with its code, is fine.
  assert.equal(sure("+1 305 123 4567"), "+13051234567");
});

test("numbers nobody can have are refused, real ones never", () => {
  for (const p of ["00000000", "0000000000", "11111111", "00123456", "+32000000000", "1234567"])
    assert.equal(isImpossiblePhone(p), true, p);
  for (const p of ["0477777777", "+32470123456", "0032470123456", "052123456", "+34600000123"])
    assert.equal(isImpossiblePhone(p), false, p);
});

test("HighLevel never gets a number nobody can have, so two people are not merged", () => {
  assert.equal(phoneForCrm("00000000"), "");
  assert.equal(phoneForCrm(undefined), "");
  assert.equal(phoneForCrm("+32470123456"), "+32470123456");
});

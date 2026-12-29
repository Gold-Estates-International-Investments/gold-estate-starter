// @ts-nocheck
import { describe, expect, test } from "bun:test";
import {
  conversations,
  isAuto,
  nameInSubject,
  nextStep,
  isDraft,
  strangeLinks,
} from "../../../scripts/outreach/replies.mjs";
import { mailFor } from "../../../scripts/outreach/texts.mjs";

const ME = "bruno@gold-estates.com";
const place = (id, name, email, extra = {}) => ({
  id,
  name,
  email,
  mailed_at: "2026-12-17T09:05:00Z",
  ...extra,
});
let n = 0;
const msg = (from, to, subject, date, extra = {}) => ({
  uid: ++n,
  box: "All",
  from,
  to: [to],
  subject,
  date: new Date(date),
  messageId: `<${n}@x>`,
  inReplyTo: null,
  headers: "",
  ...extra,
});

const bar = place(1, "Bar Sol", "barsol@example.org");
const hotel = place(2, "Hotel Mar", "info@hotelmar.example");
const all = [bar, hotel];
const subject = "Bar Sol on gold-estates.com";

describe("who answered", () => {
  test("the name in the subject, with prefixes and accents", () => {
    expect(nameInSubject("RE: Fwd: Café Ágora on gold-estates.com")).toBe("cafe agora");
    expect(nameInSubject("Your booking")).toBeNull();
  });

  test("an answer in the trash counts, and our reminder is not an answer to it", () => {
    const c = conversations(
      [
        msg(ME, bar.email, subject, "2026-12-17T08:45:00Z"),
        msg(bar.email, ME, `Re: ${subject}`, "2026-12-17T10:13:00Z", { box: "Trash" }),
        msg(ME, bar.email, `Re: ${subject}`, "2026-12-25T08:45:00Z"),
      ],
      all,
    ).get(1);
    expect(c.reply.box).toBe("Trash");
    expect(c.answer).toBeNull();
  });

  test("a colleague's address is found by the subject, and Bruno's reply to it is seen", () => {
    const c = conversations(
      [
        msg(
          "boss@hotelmar.example",
          ME,
          "RE: Hotel Mar on gold-estates.com",
          "2026-12-20T14:00:00Z",
        ),
        msg(
          ME,
          "boss@hotelmar.example",
          "Re: Hotel Mar on gold-estates.com",
          "2026-12-21T09:00:00Z",
          {
            inReplyTo: "<1@x>",
          },
        ),
      ],
      all,
    ).get(2);
    expect(c.reply.from).toBe("boss@hotelmar.example");
    expect(c.answer).not.toBeNull();
  });

  test("machine answers, bounces and our own forwards do not count", () => {
    const found = conversations(
      [
        msg(ME, bar.email, subject, "2026-12-17T08:45:00Z"),
        msg(bar.email, ME, `Re: ${subject}`, "2026-12-17T08:45:30Z"),
        msg(bar.email, ME, `Respuesta automática: ${subject}`, "2026-12-17T09:50:00Z"),
        msg(bar.email, ME, `Re: ${subject}`, "2026-12-17T09:55:00Z", {
          headers: "Auto-Submitted: auto-replied\r\n",
        }),
        msg("postmaster@example.org", ME, `Undeliverable: ${subject}`, "2026-12-17T09:56:00Z"),
        msg("colleague@gold-estates.be", ME, `Fwd: ${subject}`, "2026-12-17T10:00:00Z"),
      ],
      all,
    );
    expect(found.size).toBe(0);
    expect(isAuto({ subject: "Re: x", headers: "Auto-Submitted: no\r\n" })).toBe(false);
  });

  test("two places with one name: only the same mail domain", () => {
    const two = [hotel, place(3, "Hotel Mar", "info@other.example")];
    const s = "Re: Hotel Mar on gold-estates.com";
    const found = conversations(
      [
        msg("boss@other.example", ME, s, "2026-12-20T14:00:00Z"),
        msg("x@third.example", ME, s, "2026-12-20T15:00:00Z"),
      ],
      two,
    );
    expect([...found.keys()]).toEqual([3]);
  });
});

describe("next step", () => {
  const now = Date.parse("2026-12-26T09:00:00Z");
  const p = (x) => ({ replied_at: "2026-12-10T09:00:00Z", followups: 0, ...x });
  test("an answer first, once", () => {
    expect(nextStep(p({}), now)).toBe("answer");
    expect(nextStep(p({ draft_at: "2026-12-11T09:00:00Z" }), now)).toBeNull();
  });
  test("a follow-up 7 days after Bruno's mail, not sooner and not twice", () => {
    const a = { reply_kind: "ja", draft_at: "2026-12-11T09:00:00Z" };
    expect(nextStep(p({ ...a, answered_at: "2026-12-19T08:00:00Z" }), now)).toBe("followup");
    expect(nextStep(p({ ...a, answered_at: "2026-12-20T09:00:00Z" }), now)).toBeNull();
    const waiting = { answered_at: "2026-12-15T09:00:00Z", draft_at: "2026-12-23T09:00:00Z" };
    expect(nextStep(p({ ...a, ...waiting, followups: 1 }), now)).toBeNull();
  });
  test("no follow-up after no, later, three times or with our link online", () => {
    const old = { answered_at: "2026-10-11T09:00:00Z", replied_at: "2026-10-10T09:00:00Z" };
    expect(nextStep(p({ ...old, reply_kind: "neen" }), now)).toBeNull();
    expect(nextStep(p({ ...old, reply_kind: "later" }), now)).toBeNull();
    expect(nextStep(p({ ...old, reply_kind: "ja", followups: 3 }), now)).toBeNull();
    expect(nextStep(p({ ...old, reply_kind: "ja", link_ok: true }), now)).toBeNull();
    expect(nextStep(p({ ...old, reply_kind: "ja", followups: 2 }), now)).toBe("followup");
  });
});

test("links to other sites are refused in a draft", () => {
  expect(
    strangeLinks("See https://gold-estates.com/x and https://barsol.example", ["barsol.example"]),
  ).toEqual([]);
  expect(
    strangeLinks(
      "«https://gold-estates.com», “https://gold-estates.com”. O https://gold-estates.com.",
    ),
  ).toEqual([]);
  expect(strangeLinks("See https://evil.example/a")).toEqual(["https://evil.example/a"]);
});

test("the fixed mails: Spanish for Spain, English for Dubai, one sentence with our link", () => {
  const m = {
    name: "Bar Sol",
    market: "es",
    kind: "partner",
    place_type: "restaurant",
    page_town: "Calpe",
    step: 1,
    preview: { es: "https://dev.example/es/p", en: "https://dev.example/p" },
  };
  const pub = (u) => u.replace("https://dev.example", "https://gold-estates.com");
  const es = mailFor(m, pub);
  expect(nameInSubject(`RE: ${es.subject}`)).toBe("bar sol");
  expect(es.text).toContain("https://gold-estates.com/es/p");
  expect(es.html).toContain('<a href="https://gold-estates.com"');
  expect(es.text).toContain("¿Busca una vivienda en Calpe?");
  const en = mailFor({ ...m, market: "ae", step: 2 }, pub);
  expect(en.subject).toBe("Re: Bar Sol on gold-estates.com");
  expect(en.text).not.toContain("dev.example");
});

test("an unsent draft is never Bruno's answer", () => {
  const m = (extra = {}) => ({
    flags: new Set(["\\Seen"]),
    envelope: { messageId: "<a>" },
    ...extra,
  });
  expect(isDraft(m())).toBe(false);
  expect(isDraft(m({ flags: new Set(["\\Draft"]) }))).toBe(true);
  expect(isDraft(m({ labels: new Set(["\\Draft"]) }))).toBe(true);
  expect(isDraft(m(), new Set(["<a>"]))).toBe(true);
  expect(isDraft({ envelope: {} }, new Set(["<a>"]))).toBe(false);
});

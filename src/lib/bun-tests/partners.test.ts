// @ts-nocheck
import { describe, expect, test } from "bun:test";
import { PARTNER_ACTIONS, partnerRequestSchema } from "../pms/partner-conversations.server";
import { areaOf, nextArea, slugify, templatePage } from "../pms/partners.server";
import { byKind, byMonth } from "../pms/partner-stats";

describe("partner engine", () => {
  test("areas from market and region", () => {
    expect(areaOf("es", "Costa Blanca North")).toBe("costa-blanca");
    expect(areaOf("ES", "Costa Blanca South")).toBe("costa-blanca");
    expect(areaOf("es", "Costa de Almeria")).toBe("costa-calida-almeria");
    expect(areaOf("es", "Costa Calida")).toBe("costa-calida-almeria");
    expect(areaOf("es", "Costa de Tenerife")).toBe("tenerife");
    expect(areaOf("ae", "")).toBe("dubai");
    expect(areaOf("es", "Mallorca")).toBeNull();
  });

  test("300 picks follow the weights", () => {
    const counts = {};
    const all = new Set([
      "costa-blanca",
      "costa-del-sol",
      "costa-calida-almeria",
      "tenerife",
      "dubai",
    ]);
    for (let i = 0; i < 300; i++) {
      const a = nextArea(counts, all);
      counts[a] = (counts[a] ?? 0) + 1;
    }
    expect(counts["costa-blanca"]).toBe(105);
    expect(counts["costa-del-sol"]).toBe(45);
    expect(counts["costa-calida-almeria"]).toBe(45);
    expect(counts.tenerife).toBe(45);
    expect(counts.dubai).toBe(60);
  });

  test("an area without places is skipped", () => {
    expect(nextArea({}, new Set(["tenerife"]))).toBe("tenerife");
    expect(nextArea({}, new Set())).toBeNull();
  });

  test("template page has no 'partner' wording in the title and three languages", () => {
    const p = templatePage({
      osmId: "node/1",
      kind: "hotel",
      name: "Hotel Sol",
      url: "https://hotelsol.es",
      lat: 36.4,
      lng: -5.1,
      town: "Estepona",
      market: "es",
    });
    expect(p.en.title).toBe("Hotel Sol, Estepona");
    expect(p.translations.nl.intro).toContain("Estepona");
    expect(p.translations.es.body).toContain("Viviendas en Estepona");
    expect(slugify("Hôtel & Spa Jávea")).toBe("hotel-and-spa-javea");
  });
});

test("results per month and per kind", () => {
  const r = (
    place_type,
    mailed_at,
    replied_at = null,
    reply_kind = null,
    link_found_at = null,
  ) => ({
    kind: "partner",
    place_type,
    mailed_at,
    replied_at,
    reply_kind,
    link_found_at,
  });
  const rows = [
    r("hotel", "2026-12-12T10:00:00Z", "2026-12-20T10:00:00Z", "ja", "2027-01-05T10:00:00Z"),
    r("hotel", "2026-12-31T23:30:00Z"),
    r("restaurant", "2026-12-12T10:00:00Z", "2026-12-13T10:00:00Z", "neen"),
  ];
  expect(byMonth(rows)).toEqual([
    { key: "2027-01", mailed: 1, replied: 0, yes: 0, links: 1 }, // 23:30 UTC is January in Brussels
    { key: "2026-12", mailed: 2, replied: 2, yes: 1, links: 0 },
  ]);
  expect(byKind(rows).map((x) => x.key)).toEqual(["restaurant", "hotel"]);
});

test("the conversation actions have their own schema", () => {
  expect([...PARTNER_ACTIONS].sort()).toEqual([
    "outreach_bounced",
    "outreach_conversation_notice",
    "outreach_conversation_save",
    "outreach_conversations",
  ]);
  expect(partnerRequestSchema.safeParse({ action: "outreach_conversations" }).success).toBe(true);
  expect(partnerRequestSchema.safeParse({ action: "outreach_conversation_save" }).success).toBe(
    true,
  );
  expect(partnerRequestSchema.safeParse({ action: "outreach_bounced" }).success).toBe(false);
});

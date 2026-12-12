// @ts-nocheck
import { describe, expect, test } from "bun:test";
import { areaOf, nextArea, slugify, templatePage } from "../pms/partners.server";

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

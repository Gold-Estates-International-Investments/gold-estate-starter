// @ts-nocheck
import { describe, expect, test } from "bun:test";
import { locales } from "../../i18n/locales";
import { AREA_TYPES, TYPE_SLUG } from "../areas";
import { RUBRICS, RUBRIC_SLUG, rubricBySlug, rubricTitle } from "../rubrics";

describe("guide pages per town", () => {
  test("words are unique per language and never a type page word", () => {
    for (const { code } of locales) {
      const words = RUBRICS.map((k) => RUBRIC_SLUG[k][code]);
      expect(new Set(words).size).toBe(words.length);
      for (const w of words) {
        expect(w).toMatch(/^[a-z0-9-]+$/);
        expect(AREA_TYPES.map((t) => TYPE_SLUG[t][code])).not.toContain(w);
        expect(rubricBySlug(code, w)).toBeDefined();
      }
    }
  });
  test("titles", () => {
    expect(rubricTitle("nl-be", "advocaat", "Calpe")).toBe("Advocaten in Calpe");
    expect(rubricTitle("fr", "hotel", "Jávea")).toBe("Hôtels à Jávea");
    expect(rubricTitle("es", "attractie", "Estepona")).toBe("Qué ver en Estepona");
  });
});

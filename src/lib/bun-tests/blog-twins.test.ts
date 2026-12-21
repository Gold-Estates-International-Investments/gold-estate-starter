// @ts-nocheck
import { describe, expect, test } from "bun:test";
import { postsForLocale, twinsFor } from "../../data/blog";

const post = (id, nl, en) => ({
  id,
  date: "2021-06-01",
  topic: "kopen",
  image: "",
  text: { nl: { title: nl, excerpt: "" }, ...(en ? { en: { title: en, excerpt: "" } } : {}) },
});
const posts = [
  post(491, "Kopen in Spanje: nieuwbouw of herverkoop?", "Buying in Spain: new or resale"),
  post(290, "Kopen in Spanje: nieuwbouw of herverkoop", "New build or resale in Spain"),
  post(349, "Kopen in Spanje: nieuwbouw of herverkoop!"),
  post(12, "Een heel ander artikel over Calpe"),
];

describe("blog twins", () => {
  test("per language the lowest id is the article, the others point to it", () => {
    const nl = twinsFor(posts, "nl");
    expect([...nl.keys()].sort()).toEqual([349, 491]);
    expect(nl.get(491).id).toBe(290);
    // In English the titles differ: no twins.
    expect(twinsFor(posts, "en").size).toBe(0);
  });

  test("lists show one copy", () => {
    expect(
      postsForLocale(posts, "nl-be")
        .map((p) => p.id)
        .sort((a, b) => a - b),
    ).toEqual([12, 290]);
  });
});

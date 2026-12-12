// @ts-nocheck: bun-only test (bun:test has no types in this project).
/** The quality gate of automatic publishing (src/lib/pms/auto-publish.server.ts). */
import { describe, expect, test } from "bun:test";
import { plainText, textProblems } from "../pms/auto-publish.server";

const long = (n: number) => `<p>${Array.from({ length: n }, () => "woord").join(" ")}</p>`;

describe("auto publish quality gate", () => {
  test("plain text drops tags and scripts", () => {
    expect(plainText("<p>Hallo <b>wereld</b></p><script>x()</script>")).toBe("Hallo wereld");
  });

  test("a long, clean text passes", () => {
    expect(
      textProblems({ title: "Wonen in Torrevieja", html: long(600) }, { minWords: 500 }),
    ).toEqual([]);
  });

  test("too short is held", () => {
    expect(textProblems({ title: "Kort", html: long(100) }, { minWords: 500 })[0]).toMatch(
      /te kort/,
    );
  });

  test("competitors, portals and editor notes are held", () => {
    for (const bad of ["Bekijk ook Idealista", "NA TE KIJKEN: datum", "Mail [naam] vandaag"])
      expect(
        textProblems({ title: "Titel", html: long(600) + `<p>${bad}</p>` }, { minWords: 500 })
          .length,
      ).toBe(1);
  });

  test("a new title about a region we do not work in is held", () => {
    const p = textProblems(
      { title: "Kopen op Mallorca", html: long(600) },
      { minWords: 500, newTitle: true },
    );
    expect(p[0]).toMatch(/regio/);
    expect(
      textProblems({ title: "Kopen op Mallorca", html: long(600) }, { minWords: 500 }),
    ).toEqual([]);
  });
});

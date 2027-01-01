// No internal notes in automatic posts. Run: npm run test:links
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanPostText } from "@/lib/pms/social-text";

const LINK = "https://gold-estates.com/nl/gidsen/x?utm_source=instagram&utm_campaign=sp-in-g-1";
const POST =
  "Wat check je vóór je een voorschot betaalt? 🏗️\n\nJe ziet hoe je de nota simple controleert.\n\n👉 Download de gratis gids via de link in bio.\n\n#Spanje #notasimple";

test("the notes that were published on 1 January 2027 are cut out", () => {
  for (const note of [
    `---\nOpmerking voor de beheerder: zet deze link in de bio (met tracking): ${LINK}`,
    `---\nOpmerking voor de plaatser: in de bijschrift staat bewust geen URL (Instagram-links zijn niet klikbaar). Zet deze exacte link in de bio:\n${LINK}`,
    `Opmerking: ${LINK}`,
    `Note for the editor: put this link in the bio`,
  ])
    assert.equal(cleanPostText("instagram", `${POST}\n\n${note}`, LINK), POST);
});

test("a text that is still not clean is refused", () => {
  assert.equal(
    cleanPostText("instagram", `${POST}\n\n---\nOpmerking voor de plaatser:\n\n${LINK}`, LINK),
    null,
  );
  assert.equal(cleanPostText("instagram", `${POST}\n${LINK}`, LINK), null);
  assert.equal(cleanPostText("facebook", `${POST}\n\nhttps://example.com/`, LINK), null);
  assert.equal(cleanPostText("instagram", "Opmerking voor de beheerder: niets", LINK), null);
});

test("normal posts stay as they are", () => {
  assert.equal(cleanPostText("instagram", POST, LINK), POST);
  const fb = `${POST}\n\nDownload de gids:\n${LINK}\n\nVolg onze pagina.`;
  assert.equal(cleanPostText("facebook", fb, LINK), fb);
  const delivery = `${POST}\n\nWie weet wat hij moet nakijken, kan opmerkingen meteen laten noteren.`;
  assert.equal(cleanPostText("linkedin", delivery, LINK), delivery);
});

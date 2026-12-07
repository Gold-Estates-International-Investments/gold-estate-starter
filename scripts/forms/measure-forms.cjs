/**
 * Measures, on a phone over 4G, how long each website form takes from the click on "send" to
 * "thank you" (or an error). Sends REAL requests to the given site, always as tests: first
 * name "TEST" and an @example.com address (db/pms/082 marks them as test automatically).
 *
 *   node scripts/forms/measure-forms.cjs [base-url] [rounds] [forms…]
 *   node scripts/forms/measure-forms.cjs https://gold-estates.com 3
 *   node scripts/forms/measure-forms.cjs https://gold-estates.com 1 contact viewing-woning
 *
 * Forms: contact, viewing-woning, viewing-project, favorites, blog, woningalert, gids.
 * Needs Playwright with Chromium (pre-installed in Claude's cloud sessions).
 */
const { chromium, devices } = require("playwright");

const BASE = (process.argv[2] || "https://gold-estates.com").replace(/\/$/, "");
const ROUNDS = Number(process.argv[3] || 1);
const ONLY = process.argv.slice(4);
const RUN = Date.now().toString(36);

const PAGES = {
  contact: "/nl-be#talk",
  "viewing-woning":
    "/nl-be/aanbod/ge-pen-tener-i7274-penthouse-met-privezwembad-en-zeezicht-in-callao-salvaje",
  "viewing-project": "/nl-be/projecten/pure-sea-appartementen-penthouses-in-villajoyosa",
  favorites: "/nl-be",
  blog: "/nl-be/blog/1329-freehold-of-leasehold-in-dubai-wat-betekent-het-en-waar-mag",
  woningalert: "/nl-be/blog/1329-freehold-of-leasehold-in-dubai-wat-betekent-het-en-waar-mag",
  gids: "/nl-be/gidsen/een-woning-kopen-in-spanje-stap-voor-stap",
};
/** Texts shown while sending (before and after the change of 4 Dec 2026). */
const SENDING = ["Bezig met versturen", "Even geduld"];
/** Lighthouse's mobile "4G": 150 ms round trip, 1.6 Mbit/s down, 750 kbit/s up. */
const FOUR_G = {
  offline: false,
  latency: 150,
  downloadThroughput: (1.6 * 1024 * 1024) / 8,
  uploadThroughput: (750 * 1024) / 8,
};

async function fill(form, n, name) {
  const email = `test-${name}-${RUN}-${n}@example.com`;
  const set = async (sel, v) => {
    const el = form.locator(sel);
    if (await el.count()) await el.first().fill(v);
  };
  await set('input[name="first"]', "TEST");
  await set('input[name="last"]', `Meting ${name} ${n}`);
  await set('input[name="email"]', email);
  await set('input[name="phone"]', "0470 00 00 00");
  await set('textarea[name="msg"]', "Test van de formuliersnelheid, niet opvolgen.");
  const boxes = form.locator('input[type="checkbox"]');
  // Styled consent boxes: tick them the way a tap does.
  for (let i = 0; i < (await boxes.count()); i++)
    await boxes.nth(i).evaluate((e) => {
      if (!e.checked) e.click();
    });
}

/** Opens the page and returns the form to send (and the area to watch for the result). */
async function open(page, name) {
  await page.goto(BASE + PAGES[name], { waitUntil: "networkidle" }).catch(() => {});
  if (name === "favorites") {
    await page.evaluate(() =>
      localStorage.setItem(
        "ge.favorites.v1",
        JSON.stringify([
          {
            id: "ge-test",
            title: "TEST woning",
            town: "Callao Salvaje",
            region: "Tenerife",
            img: "",
            price: 500000,
            beds: 2,
            baths: 2,
            m2: 90,
            savedAt: new Date().toISOString(),
          },
        ]),
      ),
    );
    await page.reload({ waitUntil: "networkidle" }).catch(() => {});
    // On a phone the heart can sit in the menu: open the panel the way its button does.
    const form = page.locator("form.fav-send");
    for (let i = 0; i < 20 && !(await form.isVisible()); i++) {
      await page.evaluate(() => document.querySelector("button.fav-tool")?.click());
      await page.waitForTimeout(500);
    }
    return form;
  }
  if (name === "gids") {
    const form = page.locator("form.dl-form");
    for (let i = 0; i < 20 && !(await form.isVisible()); i++) {
      await page.locator(".dl-more-act button, button.btn-gold").first().click();
      await page.waitForTimeout(500);
    }
    return form;
  }
  const sel = {
    contact: "#talk form",
    "viewing-woning": ".pd-form form",
    "viewing-project": ".pd-form form",
    blog: "form.talk-form",
    woningalert: "form.alert-form",
  }[name];
  const form = page.locator(sel).first();
  await form.scrollIntoViewIfNeeded();
  return form;
}

async function measure(browser, name, n) {
  const context = await browser.newContext({ ...devices["iPhone 13"] });
  const page = await context.newPage();
  // Never follow the guide's PDF download.
  await page.route(/\/storage\/v1\/object\/sign\//, (r) => r.abort());
  let t0 = 0;
  let navigatedAt = 0;
  page.on("framenavigated", (f) => {
    if (t0 && f === page.mainFrame() && !navigatedAt) navigatedAt = Date.now();
  });
  try {
    const form = await open(page, name);
    await form.waitFor({ state: "visible", timeout: 20_000 });
    // The site is loaded fast; the request itself runs over 4G.
    const cdp = await context.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", FOUR_G);
    await fill(form, n, name);
    // A person needs more than 2.5 s; the bot check treats faster as a robot.
    await page.waitForTimeout(3500);
    const box = await page.evaluateHandle(() => document.body);
    t0 = Date.now();
    // A tap on the send button (as a script click: the favourites panel overlays the page).
    await form.locator('button[type="submit"]').evaluate((b) => b.click());
    const result = await page.waitForFunction(
      ([root, sending]) => {
        const done = root.querySelector(
          ".form-done:not([hidden]), .alert-done, .fav-sent, .dl-done",
        );
        if (done && done.offsetParent !== null) return { ok: true, text: done.innerText.trim() };
        const status = [...root.querySelectorAll(".form-status, .fav-status")]
          .map((s) => s.innerText.trim())
          .find((s) => s && !sending.some((w) => s.includes(w)));
        if (status) return { ok: false, text: status };
        return null;
      },
      [box, SENDING],
      { timeout: 30_000, polling: 50 },
    );
    const ms = Date.now() - t0;
    const r = await result.jsonValue();
    return { form: name, n, ms, ok: r.ok, text: r.text.slice(0, 90) };
  } catch (err) {
    // The guide form opens the PDF right after "thank you": that navigation ends the wait.
    if (t0 && (navigatedAt || /context was destroyed|navigation/i.test(String(err))))
      return {
        form: name,
        n,
        ms: (navigatedAt || Date.now()) - t0,
        ok: true,
        text: "PDF-download gestart",
      };
    return { form: name, n, ms: null, ok: false, text: String(err).split("\n")[0].slice(0, 120) };
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch();
  const names = ONLY.length ? ONLY : Object.keys(PAGES);
  const rows = [];
  for (const name of names)
    for (let n = 1; n <= ROUNDS; n++) {
      const r = await measure(browser, name, n);
      rows.push(r);
      console.log(
        `${r.form.padEnd(16)} #${r.n}  ${r.ms == null ? "  –  " : `${(r.ms / 1000).toFixed(2)} s`}  ${r.ok ? "OK " : "NOK"}  ${r.text}`,
      );
    }
  await browser.close();
  console.log(JSON.stringify(rows));
})();

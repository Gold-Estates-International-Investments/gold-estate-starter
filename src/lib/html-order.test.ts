// Tests for the head order of HTML pages. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { reorderHead, withHtmlOrder } from "./html-order.ts";

const HEAD =
  '<head><meta charSet="utf-8"/><link rel="preload" as="image" href="/logo.svg"/>' +
  '<link rel="stylesheet" href="/s.css"/><link rel="modulepreload" href="/a.js"/>' +
  '<link rel="modulepreload" href="/b.js"/><title>x</title>' +
  '<link rel="preload" href="/f.woff2" as="font" type="font/woff2" crossorigin="anonymous"/>' +
  '<link rel="preload" as="image" type="image/avif" imageSrcSet="/h.avif" fetchPriority="high"/>';

test("the LCP photo follows the stylesheet, font and modulepreloads go to the body end", () => {
  const r = reorderHead(HEAD);
  assert.equal(
    r.head,
    '<head><meta charSet="utf-8"/><link rel="preload" as="image" href="/logo.svg"/>' +
      '<link rel="stylesheet" href="/s.css"/>' +
      '<link rel="preload" as="image" type="image/avif" imageSrcSet="/h.avif" fetchPriority="high"/>' +
      "<title>x</title>",
  );
  assert.equal(
    r.tail,
    '<link rel="preload" href="/f.woff2" as="font" type="font/woff2" crossorigin="anonymous"/>' +
      '<link rel="modulepreload" href="/a.js"/><link rel="modulepreload" href="/b.js"/>',
  );
});

async function run(parts: string[], type = "text/html; charset=utf-8") {
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      for (const p of parts) c.enqueue(enc.encode(p));
      c.close();
    },
  });
  const res = withHtmlOrder(
    new Response(body, { headers: { "content-type": type, "content-length": "1" } }),
  );
  assert.equal(res.headers.get("content-length"), null);
  return res.text();
}

test("streamed page: same result however the chunks are cut", async () => {
  const page = `<!DOCTYPE html><html>${HEAD}</head><body><p>hi</p><script type="module" src="/a.js"></script></body></html>`;
  const whole = await run([page]);
  assert.ok(
    whole.includes(
      '</script><link rel="preload" href="/f.woff2" as="font" type="font/woff2" crossorigin="anonymous"/><link rel="modulepreload" href="/a.js"/><link rel="modulepreload" href="/b.js"/></body>',
    ),
  );
  for (let size = 1; size < 40; size += 3) {
    const parts: string[] = [];
    for (let i = 0; i < page.length; i += size) parts.push(page.slice(i, i + size));
    assert.equal(await run(parts), whole);
  }
});

test("pages without a head and non-HTML pass unchanged", async () => {
  assert.equal(await run(["<p>no head</p>"]), "<p>no head</p>");
  const json = withHtmlOrder(
    new Response('{"a":1}', { headers: { "content-type": "application/json" } }),
  );
  assert.equal(await json.text(), '{"a":1}');
});

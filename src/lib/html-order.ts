/**
 * Faster first paint on phones: puts the <head> of every HTML page in the order a phone needs.
 *
 * The framework writes ~55 <link rel="modulepreload"> tags (all JavaScript of the page) at the
 * top of <head>, before the photo and font preloads. On a slow mobile connection those scripts
 * took the bandwidth that the stylesheet, the font and the LCP photo needed (Lighthouse mobile,
 * 7 Dec 2026: LCP 3–4 s). Here, while the page streams:
 * - the preloads marked fetchPriority="high" (the LCP photo) move to right after the stylesheet;
 * - the font preload and the modulepreloads move to the end of <body>. They are all still
 *   there, so the page becomes interactive as fast as before; they just start after the first
 *   view is on its way. (An early font made pages whose largest element is text slower: the
 *   text shows at once in the fallback font anyway, font-display: swap.)
 * Nothing else changes; a page without </head> passes unchanged.
 */

const MODULE_PRELOAD = /<link rel="modulepreload"[^>]*>/gi;
const EARLY_PRELOAD = /<link rel="preload"(?=[^>]*fetchpriority="high")[^>]*>/gi;
const FONT_PRELOAD = /<link rel="preload"(?=[^>]*as="font")[^>]*>/gi;
const STYLESHEET = /<link rel="stylesheet"[^>]*>/i;

/** Reorders the head (everything before </head>); returns it and the tags for the body end. */
export function reorderHead(head: string): { head: string; tail: string } {
  const late: string[] = [];
  let out = head
    .replace(FONT_PRELOAD, (m) => (late.push(m), ""))
    .replace(MODULE_PRELOAD, (m) => (late.push(m), ""));
  const sheet = out.match(STYLESHEET);
  if (sheet) {
    const early: string[] = [];
    const rest = out.replace(EARLY_PRELOAD, (m) => (early.push(m), ""));
    const at = rest.search(STYLESHEET) + sheet[0].length;
    out = rest.slice(0, at) + early.join("") + rest.slice(at);
  }
  return { head: out, tail: late.join("") };
}

/** Very long heads are left alone (safety: we never hold back more than this). */
const MAX_HEAD = 300_000;

export function withHtmlOrder(response: Response): Response {
  const type = response.headers.get("content-type") ?? "";
  if (!response.body || response.status !== 200 || !type.includes("text/html")) return response;

  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buf = "";
  let headDone = false;
  let tail = "";

  const stream = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, ctl) {
      buf += decoder.decode(chunk, { stream: true });
      if (!headDone) {
        const end = buf.indexOf("</head>");
        if (end < 0) {
          if (buf.length > MAX_HEAD) {
            headDone = true;
            ctl.enqueue(encoder.encode(buf));
            buf = "";
          }
          return;
        }
        const r = reorderHead(buf.slice(0, end));
        headDone = true;
        tail = r.tail;
        buf = r.head + buf.slice(end);
      }
      if (tail) {
        const body = buf.indexOf("</body>");
        if (body >= 0) {
          buf = buf.slice(0, body) + tail + buf.slice(body);
          tail = "";
        } else {
          // "</body>" may be split over two chunks: keep the last few characters back.
          const keep = Math.min(buf.length, 6);
          ctl.enqueue(encoder.encode(buf.slice(0, buf.length - keep)));
          buf = buf.slice(buf.length - keep);
          return;
        }
      }
      ctl.enqueue(encoder.encode(buf));
      buf = "";
    },
    flush(ctl) {
      buf += decoder.decode();
      ctl.enqueue(encoder.encode(buf + tail));
    },
  });

  const headers = new Headers(response.headers);
  headers.delete("content-length");
  return new Response(response.body.pipeThrough(stream), {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

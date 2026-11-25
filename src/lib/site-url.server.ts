import { getRequest } from "@tanstack/react-start/server";

/**
 * The address links in our mails point to: PUBLIC_SITE_URL when set, otherwise the address the
 * site is running on right now (the preview address today, gold-estates.com after the move),
 * so nothing has to be changed at go-live.
 */
export function siteUrl(): string {
  const fixed = process.env["PUBLIC_SITE_URL"];
  if (fixed) return fixed.replace(/\/$/, "");
  try {
    const req = getRequest();
    if (req) {
      const u = new URL(req.url);
      const host = req.headers.get("x-forwarded-host") ?? u.host;
      const proto = req.headers.get("x-forwarded-proto") ?? u.protocol.replace(":", "");
      if (host && !/^(localhost|127\.)/.test(host)) return `${proto}://${host}`;
    }
  } catch {
    // Outside a request.
  }
  return "https://gold-estates.com";
}

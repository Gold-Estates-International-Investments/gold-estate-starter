/**
 * Cloudflare Workers: a promise started by one request cannot be awaited by another request once
 * the first one has ended ("This promise was created by a request that has since ended").
 * Memory caches that share an in-flight load between requests (rpc, placeIndex, ...) use this:
 * when the shared load is lost that way, this request simply loads it again itself.
 */
export function isCrossRequestError(e: unknown): boolean {
  const msg = String((e as { message?: unknown } | null)?.message ?? e);
  return /request that has since ended|cross_request_promise/i.test(msg);
}

export async function awaitShared<T>(shared: Promise<T>, fresh: () => Promise<T>): Promise<T> {
  try {
    return await shared;
  } catch (e) {
    if (isCrossRequestError(e)) return fresh();
    throw e;
  }
}

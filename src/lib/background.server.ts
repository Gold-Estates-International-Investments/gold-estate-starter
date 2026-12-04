/**
 * Work that may finish after the answer has gone to the visitor (Cloudflare ctx.waitUntil).
 * src/server.ts runs every request inside withRequestContext(ctx); a server function then calls
 * runInBackground(task) and answers at once. Without a Worker context (local dev) the task still
 * runs; it is simply not tied to the request. A task never throws into the caller.
 */
import { AsyncLocalStorage } from "node:async_hooks";

type Ctx = { waitUntil?: (p: Promise<unknown>) => void } | null | undefined;

const KEY = Symbol.for("gold-estates:request-ctx");
const g = globalThis as unknown as Record<symbol, AsyncLocalStorage<Ctx> | undefined>;
const storage = (g[KEY] ??= new AsyncLocalStorage<Ctx>());

/** Runs `fn` with the Worker's execution context available to runInBackground(). */
export function withRequestContext<T>(ctx: unknown, fn: () => T): T {
  return storage.run(ctx as Ctx, fn);
}

/** True when tasks can outlive the response (in the Cloudflare Worker). */
export function canRunInBackground(): boolean {
  return typeof storage.getStore()?.waitUntil === "function";
}

/** Starts `task` now and lets it finish after the response. Errors are logged, never thrown. */
export function runInBackground(label: string, task: () => Promise<unknown>): void {
  const p = (async () => {
    try {
      await task();
    } catch (err) {
      console.error(`background: ${label} failed`, err);
    }
  })();
  const ctx = storage.getStore();
  if (typeof ctx?.waitUntil === "function") ctx.waitUntil.call(ctx, p);
}

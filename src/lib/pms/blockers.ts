/**
 * PMS → Wie mag blokkeren: browser client of XMS Messenger, which holds the list of people who may
 * block a leaving colleague and put them back (src/server/vertrek-rechten.ts there).
 */
import { getBlockersPass } from "./blockers.functions";

const HUB = "https://xms-messenger.vibepreview.app/api/v1/vertrek-rechten";

export interface Blocker {
  email: string;
  naam: string;
  aan: boolean;
  /** The owner: always on. */
  vast: boolean;
  /** No account in our Google Workspace. */
  extern: boolean;
}

async function call(body: Record<string, unknown>): Promise<Blocker[]> {
  // A fresh pass per call: this page is used a few times a year.
  const { pass } = await getBlockersPass();
  let response: Response;
  try {
    response = await fetch(HUB, {
      method: "POST",
      headers: { Authorization: `Bearer ${pass}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("XMS Messenger is nu niet bereikbaar. Probeer het zo opnieuw.");
  }
  const json = (await response.json().catch(() => null)) as {
    personen?: Blocker[];
    error?: { message?: string };
  } | null;
  if (!response.ok || !json?.personen)
    throw new Error(json?.error?.message ?? `XMS Messenger gaf fout ${response.status}.`);
  return json.personen;
}

export const blockersApi = {
  list: () => call({ actie: "lijst" }),
  set: (email: string, aan: boolean, naam?: string) =>
    call({ actie: "zet", email, aan, ...(naam ? { naam } : {}) }),
};
export type BlockersApi = typeof blockersApi;

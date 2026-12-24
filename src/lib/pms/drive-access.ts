/**
 * PMS → Drive-toegangen: browser client of XMS Messenger, which reads and changes the sharing of
 * the owner's Google Drive files. Nothing is stored here; file names only live in the open page.
 */
import { getDrivePass } from "./drive-access.functions";

const HUB = "https://xms-messenger.vibepreview.app/api/v1/drive-toegang";

export type DrivePart = "links" | "personen" | "drives";

export interface DriveAccount {
  alias: string;
  email: string;
  gekoppeld: boolean;
  /** When each part was last read completely, or null. */
  gelezen: Record<DrivePart, string | null>;
}

interface DrivePlaceBase {
  account: string;
  bestand_id: string;
  recht_id: string;
  naam: string;
  map: boolean;
  soort: string;
  link: string;
  rol: string;
  /** Shared items below this folder that get the same access from it. */
  eronder: number;
  eigenaar: string;
  van_mij: boolean;
  /** False when only the file's owner can change it. */
  kan: boolean;
}

export interface DriveLink extends DrivePlaceBase {
  vindbaar: boolean;
  gewijzigd: string;
  gevoelig: boolean;
  bewust: boolean;
}

export interface DrivePlace extends DrivePlaceBase {
  drive: boolean;
  /** Files (bestand_id in `links`) whose open link still lets anyone in here. */
  open_links: string[];
}

export interface DrivePerson {
  sleutel: string;
  naam: string;
  email: string;
  soort: string;
  plaatsen: DrivePlace[];
}

export interface DriveLogRow {
  id: number;
  account: string;
  naam: string;
  map: boolean;
  wie: string;
  rol: string;
  status: "bezig" | "weg" | "mislukt" | "terug_bezig" | "terug";
  melding: string | null;
  weg_op: string;
  terug_tot: string;
  terug_op: string | null;
}

export interface DriveOverview {
  accounts: DriveAccount[];
  links: DriveLink[];
  personen: DrivePerson[];
  logboek: DriveLogRow[];
}

export interface DriveItem {
  account: string;
  bestand_id: string;
  recht_id: string;
}

export interface DriveRemoved {
  bestand_id: string;
  recht_id: string;
  ok: boolean;
  melding?: string;
  log_id?: number | null;
}

let pass: { value: string; at: number } | null = null;

async function call<T>(body: Record<string, unknown>, retry = true): Promise<T> {
  if (!pass || Date.now() - pass.at > 8 * 60_000)
    pass = { value: (await getDrivePass()).pass, at: Date.now() };
  let response: Response;
  try {
    response = await fetch(HUB, {
      method: "POST",
      headers: { Authorization: `Bearer ${pass.value}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("XMS Messenger is nu niet bereikbaar. Probeer het zo opnieuw.");
  }
  if (response.status === 401 && retry) {
    pass = null;
    return call(body, false);
  }
  const json = (await response.json().catch(() => null)) as
    (T & { error?: { message?: string } }) | null;
  if (!response.ok || !json)
    throw new Error(json?.error?.message ?? `XMS Messenger gaf fout ${response.status}.`);
  return json;
}

export const driveApi = {
  overview: () => call<DriveOverview>({ actie: "overzicht" }),
  read: (account: string, deel: DrivePart, run?: string, pagina?: string) =>
    call<{ run: string; gelezen: number; volgende: string | null }>({
      actie: "lezen",
      account,
      deel,
      ...(run ? { run } : {}),
      ...(pagina ? { pagina } : {}),
    }),
  remove: (items: DriveItem[]) =>
    call<{ resultaat: DriveRemoved[] }>({
      actie: "weghalen",
      items: items.map(({ account, bestand_id, recht_id }) => ({ account, bestand_id, recht_id })),
    }),
  restore: (id: number) => call<{ melding: string }>({ actie: "terugzetten", id }),
  keepOpen: (bestand_id: string, rol: string | null) =>
    call<{ ok: true }>({ actie: "bewust_open", bestand_id, rol }),
};
export type DriveApi = typeof driveApi;

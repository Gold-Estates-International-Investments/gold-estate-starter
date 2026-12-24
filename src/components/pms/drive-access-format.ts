/** Labels and formats of PMS → Drive-toegangen, shared by the page and its confirmation. */
import type { DriveItem, DrivePerson, DrivePlace } from "@/lib/pms/drive-access";

const TEAM = /@(gold-estates\.(be|com)|xms-marketing\.com)$/i;

const ROLES: Record<string, string> = {
  reader: "Lezen",
  commenter: "Reageren",
  writer: "Bewerken",
  fileOrganizer: "Inhoud beheren",
  organizer: "Beheerder",
  owner: "Eigenaar",
  onbekend: "Niet te zien",
};
export const role = (r: string) => ROLES[r] ?? r;
export const canEdit = (r: string) => ["writer", "fileOrganizer", "organizer"].includes(r);

const KINDS: Array<[RegExp, string]> = [
  [/spreadsheet|excel/, "Rekenblad"],
  [/document|word/, "Document"],
  [/presentation|powerpoint/, "Presentatie"],
  [/pdf/, "Pdf"],
  [/^image\//, "Afbeelding"],
  [/^video\//, "Video"],
  [/form/, "Formulier"],
];
const kind = (mime: string) => KINDS.find(([re]) => re.test(mime))?.[1] ?? "Bestand";

export const num = (n: number) => n.toLocaleString("nl-BE");
export const plural = (n: number, one: string, many: string) => `${num(n)} ${n === 1 ? one : many}`;
export const date = (iso: string) =>
  new Date(iso).toLocaleDateString("nl-BE", { day: "numeric", month: "short", year: "numeric" });
export const moment = (iso: string) =>
  new Date(iso).toLocaleString("nl-BE", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
export const message = (e: unknown) => (e instanceof Error ? e.message : "Er ging iets mis.");
export const itemKey = (i: DriveItem) => `${i.bestand_id}|${i.recht_id}`;
export const initials = (name: string) =>
  name
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

export function what(x: { map: boolean; soort: string; eronder: number; drive?: boolean }) {
  if (x.drive) return "Gedeelde drive";
  if (!x.map) return kind(x.soort);
  return x.eronder ? `Map, geldt ook voor ${num(x.eronder)} gedeelde items erin` : "Map";
}

/** A technical account of an app, not a person: removing it can stop that app. */
export const isApp = (p: DrivePerson) => /\.gserviceaccount\.com$/i.test(p.email);

export function personKind(p: DrivePerson) {
  if (p.soort === "domain") return "Heel het domein";
  if (p.soort === "group") return "Groep";
  if (isApp(p)) return "App, geen persoon";
  return TEAM.test(p.email) ? "Collega" : "Extern";
}

/** Why a place cannot be removed here. */
export function cannot(x: DrivePlace) {
  if (x.rol === "owner") return "Eigen map van deze persoon";
  if (x.drive) return "Alleen een beheerder kan dit";
  return x.eigenaar.includes("@") ? `Alleen ${x.eigenaar} kan dit` : "Alleen de eigenaar kan dit";
}

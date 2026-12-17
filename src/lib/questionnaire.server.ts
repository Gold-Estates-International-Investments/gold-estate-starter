/**
 * Live counts for the campaign questionnaires (src/data/questionnaires.ts): how many published
 * homes for sale match the answers so far, and a few of them after the contact step. Uses the
 * same search as the listings (search_properties, db/pms/057), so the number is the site's own.
 */
import type { Listing } from "@/data/gold-estates";
import {
  Q_TYPES,
  Q_WISHES,
  questionnaireBySlug,
  type Questionnaire,
  type QuestionnaireFilter,
} from "@/data/questionnaires";
import { REGIONS } from "./areas";
import { finishCards, rpc, toListing, type Row } from "./listings.server";
import { memo } from "./memo.server";
import { norm } from "./places";
import { placeIndex } from "./places.server";

/** Every database spelling of the towns of one group ("Villajoyosa" and "La Villajoyosa / …"). */
async function townNames(q: Questionnaire, ids: string[]): Promise<string[]> {
  const region = REGIONS.find((r) => r.key === q.regionKey);
  const wanted = new Set(
    q.towns.filter((t) => ids.includes(t.id)).flatMap((t) => t.names.map(norm)),
  );
  const out = new Set<string>(q.towns.filter((t) => ids.includes(t.id)).flatMap((t) => t.names));
  const index = await placeIndex();
  for (const p of index?.places ?? []) {
    if (region && p.region && p.region !== region.db) continue;
    const keys = [p.label, ...p.names].map(norm);
    if (keys.some((k) => wanted.has(k))) for (const n of p.names) out.add(n);
  }
  return [...out];
}

type Relax = "wishes" | "beds" | "types" | "towns";
const RELAX: Relax[] = ["wishes", "beds", "types", "towns"];

async function args(q: Questionnaire, f: QuestionnaireFilter): Promise<Record<string, unknown>> {
  const region = REGIONS.find((r) => r.key === q.regionKey)!;
  const budget = q.budgets.find((b) => b.id === f.budget);
  const filters = new Set((f.wishes ?? []).map((w) => Q_WISHES[w]?.filter).filter(Boolean));
  return {
    _locale: "nl-be",
    _country: region.country,
    ...(region.country === "es" ? { _region: region.db } : {}),
    _condition: "new_build",
    _types: f.types?.length ? f.types.flatMap((t) => [...Q_TYPES[t].codes]) : null,
    _towns: f.towns?.length ? await townNames(q, f.towns) : null,
    _min_beds: f.beds ?? null,
    _min_price: budget?.min ?? null,
    _max_price: budget?.max ?? null,
    _sea: filters.has("sea"),
    _golf: filters.has("golf"),
    _pool: filters.has("pool"),
  };
}

const total = (rows: Row[]) => Number(rows[0]?.total ?? 0);

export interface QuestionnaireCount {
  total: number;
  /** Answers left out because nothing matched them all (closest homes instead). */
  relaxed: Relax[];
}

/** Homes that match the answers; with none, the answers are dropped one by one, wishes first. */
export async function questionnaireCount(f: QuestionnaireFilter): Promise<QuestionnaireCount> {
  const q = questionnaireBySlug(f.slug);
  if (!q) return { total: 0, relaxed: [] };
  let cur = f;
  const relaxed: Relax[] = [];
  for (let i = 0; i <= RELAX.length; i++) {
    const n = total(await rpc<Row[]>("search_properties", { ...(await args(q, cur)), _limit: 1 }));
    if (n > 0 || i === RELAX.length) return { total: n, relaxed };
    const key = RELAX[i]!;
    if (cur[key] === undefined || (Array.isArray(cur[key]) && !(cur[key] as unknown[]).length))
      continue;
    cur = { ...cur, [key]: undefined };
    relaxed.push(key);
  }
  return { total: 0, relaxed };
}

/** The questionnaire with the homes per town group and per budget, for the first screen. */
export function questionnaireStart(slug: string) {
  const q = questionnaireBySlug(slug);
  if (!q) return Promise.resolve(null);
  return memo(`questionnaire:${slug}`, 10 * 60_000, async () => {
    const base = { slug };
    const [all, towns, budgets] = await Promise.all([
      questionnaireCount(base),
      Promise.all(
        q.towns.map(
          async (t) =>
            [t.id, (await questionnaireCount({ ...base, towns: [t.id] })).total] as const,
        ),
      ),
      Promise.all(
        q.budgets.map(
          async (b) => [b.id, (await questionnaireCount({ ...base, budget: b.id })).total] as const,
        ),
      ),
    ]);
    return {
      total: all.total,
      towns: Object.fromEntries(towns),
      budgets: Object.fromEntries(budgets),
      at: new Date().toISOString(),
    };
  });
}

/** A few matching homes, shown after the contact step. */
export async function questionnaireHomes(f: QuestionnaireFilter, n = 3): Promise<Listing[]> {
  const q = questionnaireBySlug(f.slug);
  if (!q) return [];
  const { relaxed } = await questionnaireCount(f);
  const cur = { ...f };
  for (const key of relaxed) cur[key] = undefined;
  const rows = await rpc<Row[]>("search_properties", {
    ...(await args(q, cur)),
    _sort: "match",
    _limit: n,
  });
  const items = rows.map(toListing);
  await finishCards(items, "nl-be");
  return items;
}

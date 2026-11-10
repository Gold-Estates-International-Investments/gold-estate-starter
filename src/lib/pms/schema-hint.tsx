/** Explains a failed PMS query, e.g. when the schema has not been applied yet. */
export function SchemaHint({ error }: { error: unknown }) {
  const msg = error instanceof Error ? error.message : JSON.stringify(error);
  const missing = /does not exist|schema cache|relation/i.test(msg);
  return (
    <div className="mt-4 border border-destructive/40 bg-white p-4 text-sm">
      {missing
        ? "De PMS-tabellen bestaan nog niet in de database. Laat db/pms/001_pms_core.sql uitvoeren in Cloud."
        : `Fout bij het laden: ${msg}`}
    </div>
  );
}

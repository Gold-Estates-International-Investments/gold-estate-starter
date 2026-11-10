import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { usePmsAuth } from "@/lib/pms/auth";
import {
  ROLE_LABELS,
  db,
  formatDate,
  type AppRole,
  type Profile,
  type UserRole,
} from "@/lib/pms/db";
import { SchemaHint } from "@/lib/pms/schema-hint";

export const Route = createFileRoute("/pms-admin/gebruikers")({
  component: UsersPage,
});

const ROLES: AppRole[] = ["admin", "employee", "agent"];

function UsersPage() {
  const auth = usePmsAuth();
  const qc = useQueryClient();

  const users = useQuery({
    queryKey: ["pms", "users"],
    queryFn: async () => {
      const [profiles, roles] = await Promise.all([
        db.from("profiles").select("*").order("created_at"),
        db.from("user_roles").select("user_id, role"),
      ]);
      if (profiles.error) throw profiles.error;
      if (roles.error) throw roles.error;
      const byUser = new Map<string, AppRole[]>();
      for (const r of (roles.data ?? []) as UserRole[]) {
        byUser.set(r.user_id, [...(byUser.get(r.user_id) ?? []), r.role]);
      }
      return ((profiles.data ?? []) as Profile[]).map((p) => ({
        ...p,
        roles: byUser.get(p.id) ?? [],
      }));
    },
  });

  const setRole = useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: AppRole | "" }) => {
      const del = await db.from("user_roles").delete().eq("user_id", userId);
      if (del.error) throw del.error;
      if (role) {
        const ins = await db.from("user_roles").insert({ user_id: userId, role });
        if (ins.error) throw ins.error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["pms", "users"] }),
  });

  const setActive = useMutation({
    mutationFn: async ({ userId, active }: { userId: string; active: boolean }) => {
      const res = await db.from("profiles").update({ active }).eq("id", userId);
      if (res.error) throw res.error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["pms", "users"] }),
  });

  return (
    <div className="max-w-5xl">
      <h1 className="text-2xl font-light">Gebruikers</h1>
      <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
        Nieuwe collega's maken zelf een account aan via de loginpagina. Daarna geef je hier hun rol.
        Zonder rol hebben ze geen toegang.
      </p>

      {users.error && <SchemaHint error={users.error} />}
      {(setRole.error || setActive.error) && (
        <SchemaHint error={setRole.error ?? setActive.error} />
      )}

      <div className="mt-6 overflow-x-auto bg-white">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr className="border-b border-line">
              <th className="px-4 py-2 font-medium">Naam</th>
              <th className="px-4 py-2 font-medium">E-mail</th>
              <th className="px-4 py-2 font-medium">Rol</th>
              <th className="px-4 py-2 font-medium">Actief</th>
              <th className="px-4 py-2 font-medium">Aangemaakt</th>
            </tr>
          </thead>
          <tbody>
            {(users.data ?? []).map((u) => {
              const self = u.id === auth.session?.user.id;
              const editable = auth.isAdmin && !self;
              return (
                <tr key={u.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-2">{u.full_name || "—"}</td>
                  <td className="px-4 py-2">{u.email}</td>
                  <td className="px-4 py-2">
                    {editable ? (
                      <select
                        value={u.roles[0] ?? ""}
                        onChange={(e) =>
                          setRole.mutate({ userId: u.id, role: e.target.value as AppRole | "" })
                        }
                        className="h-8 border border-input bg-white px-2 text-sm"
                      >
                        <option value="">Geen toegang</option>
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABELS[r]}
                          </option>
                        ))}
                      </select>
                    ) : (
                      u.roles.map((r) => ROLE_LABELS[r]).join(", ") || "Geen toegang"
                    )}
                  </td>
                  <td className="px-4 py-2">
                    {editable ? (
                      <input
                        type="checkbox"
                        checked={u.active}
                        onChange={(e) =>
                          setActive.mutate({ userId: u.id, active: e.target.checked })
                        }
                      />
                    ) : u.active ? (
                      "Ja"
                    ) : (
                      "Nee"
                    )}
                  </td>
                  <td className="px-4 py-2 text-xs text-muted-foreground">
                    {formatDate(u.created_at)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

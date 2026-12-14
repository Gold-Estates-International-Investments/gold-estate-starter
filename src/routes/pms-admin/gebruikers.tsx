import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { createPmsUser, deletePmsUser } from "@/lib/pms/users.functions";

export const Route = createFileRoute("/pms-admin/gebruikers")({
  component: UsersPage,
});

const ROLES: AppRole[] = ["admin", "employee", "agent"];

function UsersPage() {
  const auth = usePmsAuth();
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);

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

  const refresh = () => qc.invalidateQueries({ queryKey: ["pms", "users"] });

  const setRole = useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: AppRole | "" }) => {
      const del = await db.from("user_roles").delete().eq("user_id", userId);
      if (del.error) throw del.error;
      if (role) {
        const ins = await db.from("user_roles").insert({ user_id: userId, role });
        if (ins.error) throw ins.error;
      }
    },
    onSuccess: refresh,
  });

  const setActive = useMutation({
    mutationFn: async ({ userId, active }: { userId: string; active: boolean }) => {
      const res = await db.from("profiles").update({ active }).eq("id", userId);
      if (res.error) throw res.error;
    },
    onSuccess: refresh,
  });

  const remove = useMutation({
    mutationFn: (userId: string) => deletePmsUser({ data: { userId } }),
    onSuccess: refresh,
  });

  const mutationError = setRole.error ?? setActive.error ?? remove.error;

  return (
    <div className="wrap py-8 md:py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-light tracking-[-0.03em] md:text-5xl">Gebruikers</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Dit zijn dezelfde gebruikers als onder Cloud → Users. Een gebruiker zonder rol heeft
            geen toegang tot het PMS.
          </p>
        </div>
        {auth.isAdmin && !adding && (
          <Button onClick={() => setAdding(true)}>Gebruiker toevoegen</Button>
        )}
      </div>

      {adding && (
        <AddUserForm
          onDone={() => {
            setAdding(false);
            void refresh();
          }}
        />
      )}

      {users.error && <SchemaHint error={users.error} />}
      {mutationError && <SchemaHint error={mutationError} />}

      <div className="mt-6 overflow-x-auto bg-white">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr className="border-b border-line">
              <th className="px-4 py-2 font-medium">Naam</th>
              <th className="px-4 py-2 font-medium">E-mail</th>
              <th className="px-4 py-2 font-medium">Rol</th>
              <th className="px-4 py-2 font-medium">Actief</th>
              <th className="px-4 py-2 font-medium">Aangemaakt</th>
              <th className="px-4 py-2" />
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
                  <td className="px-4 py-2 text-right">
                    {editable && (
                      <button
                        type="button"
                        className="text-xs text-destructive underline underline-offset-4"
                        disabled={remove.isPending}
                        onClick={() => {
                          if (window.confirm(`${u.email} definitief verwijderen?`)) {
                            remove.mutate(u.id);
                          }
                        }}
                      >
                        Verwijderen
                      </button>
                    )}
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

function AddUserForm({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<AppRole | "">("employee");
  const [password, setPassword] = useState("");
  const [result, setResult] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () =>
      createPmsUser({
        data: {
          email,
          fullName,
          role,
          password,
          redirectTo: `${window.location.origin}/pms-admin/${role ? "account" : "email-signatures"}`,
        },
      }),
    onSuccess: (res) => {
      setResult(
        res.invited
          ? `Uitnodiging verstuurd naar ${email}. Via de link kiest de gebruiker een wachtwoord.`
          : `${email} is aangemaakt en kan meteen inloggen.`,
      );
    },
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    create.mutate();
  }

  if (result) {
    return (
      <div className="mt-6 bg-white p-5 text-sm">
        <p>{result}</p>
        <Button className="mt-4" variant="outline" onClick={onDone}>
          Sluiten
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 grid gap-4 bg-white p-5 md:grid-cols-2">
      <div className="space-y-1.5">
        <Label htmlFor="new-name">Naam</Label>
        <Input
          id="new-name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          required
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="new-email">E-mail</Label>
        <Input
          id="new-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="new-role">Rol</Label>
        <select
          id="new-role"
          value={role}
          onChange={(e) => setRole(e.target.value as AppRole | "")}
          className="h-9 w-full border border-input bg-white px-3 text-sm"
        >
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
          <option value="">Alleen e-mailhandtekening</option>
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="new-password">Wachtwoord (optioneel)</Label>
        <Input
          id="new-password"
          type="text"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          minLength={10}
          placeholder="Leeg laten = uitnodiging per e-mail"
          autoComplete="off"
        />
      </div>
      {create.error && (
        <p className="text-sm text-destructive md:col-span-2">
          {create.error instanceof Error ? create.error.message : String(create.error)}
        </p>
      )}
      <div className="flex gap-2 md:col-span-2">
        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? "Bezig…" : "Toevoegen"}
        </Button>
        <Button type="button" variant="outline" onClick={onDone}>
          Annuleren
        </Button>
      </div>
    </form>
  );
}

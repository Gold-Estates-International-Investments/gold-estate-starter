import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePmsAuth } from "@/lib/pms/auth";
import { ROLE_LABELS, db } from "@/lib/pms/db";

/** Own account: name and password. Invitation and reset links land here. */
export const Route = createFileRoute("/pms-admin/account")({
  component: AccountPage,
});

function AccountPage() {
  const auth = usePmsAuth();
  const [fullName, setFullName] = useState(auth.profile?.full_name ?? "");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      if (auth.session && fullName !== (auth.profile?.full_name ?? "")) {
        const res = await db
          .from("profiles")
          .update({ full_name: fullName })
          .eq("id", auth.session.user.id);
        if (res.error) throw res.error;
      }
      if (password) {
        const res = await db.auth.updateUser({ password });
        if (res.error) throw res.error;
        setPassword("");
      }
      await auth.refresh();
      setMessage("Opgeslagen.");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-md">
      <h1 className="text-2xl font-light">Mijn account</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {auth.session?.user.email} · {auth.roles.map((r) => ROLE_LABELS[r]).join(", ")}
      </p>
      <form onSubmit={onSubmit} className="mt-6 space-y-4 bg-white p-5">
        <div className="space-y-1.5">
          <Label htmlFor="acc-name">Naam</Label>
          <Input id="acc-name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="acc-password">Nieuw wachtwoord</Label>
          <Input
            id="acc-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={10}
            autoComplete="new-password"
            placeholder="Leeg laten om niet te wijzigen"
          />
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        {message && <p className="text-sm text-gold-ink">{message}</p>}
        <Button type="submit" disabled={busy}>
          {busy ? "Bezig…" : "Opslaan"}
        </Button>
      </form>
    </div>
  );
}

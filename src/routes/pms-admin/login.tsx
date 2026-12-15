import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePmsAuth } from "@/lib/pms/auth";
import { db } from "@/lib/pms/db";

export const Route = createFileRoute("/pms-admin/login")({
  component: LoginPage,
});

type Mode = "login" | "reset";

/**
 * Team members have one login, on either gold-estates.be or gold-estates.com (the other address
 * is an alias in Google Workspace). Both work here: the typed address first, then the other one.
 */
const TEAM_DOMAINS = ["gold-estates.be", "gold-estates.com"];

function loginAddresses(typed: string): string[] {
  const email = typed.trim().toLowerCase();
  const [local, domain] = email.split("@");
  if (!local || !domain || !TEAM_DOMAINS.includes(domain)) return [email];
  return [email, ...TEAM_DOMAINS.filter((d) => d !== domain).map((d) => `${local}@${d}`)];
}

function LoginPage() {
  const auth = usePmsAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (auth.ready && auth.session) void navigate({ to: "/pms-admin", replace: true });
  }, [auth.ready, auth.session, navigate]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      if (mode === "login") {
        let lastError: unknown = null;
        for (const address of loginAddresses(email)) {
          const { error } = await db.auth.signInWithPassword({ email: address, password });
          if (!error) {
            lastError = null;
            break;
          }
          lastError = error;
        }
        if (lastError) throw lastError;
      } else {
        // Only the address that has a login gets the e-mail.
        for (const address of loginAddresses(email)) {
          const { error } = await db.auth.resetPasswordForEmail(address, {
            redirectTo: `${window.location.origin}/pms-admin/account`,
          });
          if (error) throw error;
        }
        setMessage("Als dit adres bestaat, ontvang je een e-mail om je wachtwoord te herstellen.");
      }
    } catch (err) {
      setError(translateError(err));
    } finally {
      setBusy(false);
    }
  }

  const titles: Record<Mode, string> = {
    login: "Inloggen",
    reset: "Wachtwoord vergeten",
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-ink px-4 py-12">
      <div className="w-full max-w-sm bg-white p-8">
        <img
          src="/assets/logo-positive.svg"
          alt="Gold Estates International Investments"
          width={482}
          height={89}
          className="h-auto w-56"
        />
        <div className="mt-4 text-xs font-semibold tracking-[0.2em] text-gold-ink">PMS</div>
        <h1 className="mt-2 text-2xl font-light">{titles[mode]}</h1>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="email">E-mail</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </div>
          {mode !== "reset" && (
            <div className="space-y-1.5">
              <Label htmlFor="password">Wachtwoord</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </div>
          )}

          {error && <p className="text-sm text-destructive">{error}</p>}
          {message && <p className="text-sm text-gold-ink">{message}</p>}

          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Even geduld…" : titles[mode]}
          </Button>
        </form>

        <div className="mt-6 flex flex-col gap-2 text-sm text-muted-foreground">
          {mode !== "login" && (
            <button type="button" className="text-left underline" onClick={() => setMode("login")}>
              Terug naar inloggen
            </button>
          )}
          {mode === "login" && (
            <button type="button" className="text-left underline" onClick={() => setMode("reset")}>
              Wachtwoord vergeten?
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function translateError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/invalid login credentials/i.test(msg)) return "E-mail of wachtwoord is onjuist.";
  if (/email not confirmed/i.test(msg))
    return "Bevestig eerst je e-mailadres via de link in je mailbox.";
  if (/already registered/i.test(msg)) return "Er bestaat al een account met dit e-mailadres.";
  if (/password/i.test(msg) && /characters/i.test(msg)) return "Het wachtwoord is te kort.";
  return msg;
}

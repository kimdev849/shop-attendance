"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, LoaderCircle, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";

export default function ResetPasswordPage() {
  // Lecture du token côté client : évite d'imposer une frontière Suspense à
  // useSearchParams et permet de rendre la page statiquement.
  const [token, setToken] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setToken(params.get("token") ?? "");
  }, []);

  const tooShort = password.length > 0 && password.length < 8;
  const mismatch = confirm.length > 0 && confirm !== password;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setError(null);
    setLoading(true);
    try {
      await api.auth.resetPassword(token, password);
      setDone(true);
    } catch (err: any) {
      setError(err?.response?.data?.message ?? "Impossible de modifier le mot de passe. Réessayez.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-gradient-to-br from-background via-background to-primary/5 p-4">
      <div className="animate-rise w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-3">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/25 ring-4 ring-primary/10">
            <ShieldCheck className="h-7 w-7" />
          </div>
          <div className="text-center">
            <h1 className="text-xl font-bold tracking-tight text-foreground">ShopAttendance</h1>
            <p className="mt-1 text-sm text-muted-foreground">Nouveau mot de passe</p>
          </div>
        </div>

        <Card className="border-border/50 shadow-lg shadow-black/5">
          <CardContent className="p-6">
            {done ? (
              <div className="space-y-5">
                <div className="flex items-start gap-3 rounded-xl bg-primary/10 px-4 py-3 text-sm text-foreground">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <p>
                    Mot de passe réinitialisé. Toutes les sessions actives ont été déconnectées :
                    connectez-vous avec votre nouveau mot de passe.
                  </p>
                </div>
                <Link
                  href="/login"
                  className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-primary text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                >
                  Se connecter
                </Link>
              </div>
            ) : token === "" ? (
              <div className="space-y-5">
                <div className="rounded-xl bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
                  Ce lien de réinitialisation est incomplet ou invalide.
                </div>
                <Link
                  href="/forgot-password"
                  className="flex items-center justify-center gap-1.5 text-sm font-medium text-primary hover:underline"
                >
                  Demander un nouveau lien
                </Link>
                <Link
                  href="/login"
                  className="flex items-center justify-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Retour à la connexion
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="space-y-2">
                  <Label
                    htmlFor="password"
                    className="text-xs font-medium uppercase tracking-wider text-muted-foreground"
                  >
                    Nouveau mot de passe
                  </Label>
                  <Input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="8 caractères minimum"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    className="h-11 rounded-xl"
                  />
                  {tooShort && (
                    <p className="text-xs text-destructive">8 caractères minimum.</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label
                    htmlFor="confirm"
                    className="text-xs font-medium uppercase tracking-wider text-muted-foreground"
                  >
                    Confirmer le mot de passe
                  </Label>
                  <Input
                    id="confirm"
                    type="password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="new-password"
                    required
                    className="h-11 rounded-xl"
                  />
                  {mismatch && (
                    <p className="text-xs text-destructive">Les deux mots de passe ne correspondent pas.</p>
                  )}
                </div>

                {error && (
                  <div className="rounded-xl bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
                    {error}
                  </div>
                )}

                <Button
                  type="submit"
                  className="h-11 w-full rounded-xl text-sm font-semibold"
                  disabled={loading || password.length < 8 || password !== confirm}
                >
                  {loading && <LoaderCircle className="h-4 w-4 animate-spin" />}
                  Enregistrer le mot de passe
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

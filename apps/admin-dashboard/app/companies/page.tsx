"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Building2,
  Store,
  Users,
  Tablet,
  CheckCircle2,
  Clock,
  Plus,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";
import { AppShell } from "@/components/layout/shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";

interface CompanyRow {
  id: string;
  name: string;
  code: string;
  contactEmail?: string | null;
  phone?: string | null;
  status: "ACTIVE" | "INACTIVE";
  shopsCount: number;
  activeShopsCount: number;
  workersCount: number;
  devicesCount: number;
  usersCount: number;
  presentToday: number;
  lateToday: number;
  absentToday: number;
}

interface Overview {
  totals: {
    companies: number;
    activeCompanies: number;
    shops: number;
    workers: number;
    devices: number;
    presentToday: number;
    lateToday: number;
    absentToday: number;
  };
  companies: CompanyRow[];
  unassignedShops: number;
}

const EMPTY_FORM = { name: "", code: "", contactEmail: "", phone: "" };

function Metric({ icon: Icon, label, value }: { icon: any; label: string; value: number }) {
  return (
    <div className="flex items-center gap-2">
      <Icon className="h-3.5 w-3.5 text-muted-foreground" />
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-xs font-semibold tabular-nums text-foreground">{value}</span>
    </div>
  );
}

function StatCard({ icon: Icon, label, value }: { icon: any; label: string; value: number }) {
  return (
    <Card>
      <CardContent className="flex items-center justify-between p-4">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">{label}</p>
          <p className="mt-1 text-xl font-bold tabular-nums tracking-tight text-foreground sm:text-2xl">{value}</p>
        </div>
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
          <Icon className="h-5 w-5 text-primary" />
        </div>
      </CardContent>
    </Card>
  );
}

export default function CompaniesPage() {
  const { user, isLoading } = useAuth();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  const isSuperAdmin = user?.role === "SUPER_ADMIN";

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.companies.overview();
      setOverview(data);
      setError(null);
    } catch (err: any) {
      setError(
        err?.response?.status === 403
          ? "Cette page est réservée au super administrateur."
          : err?.response?.data?.message ?? "Impossible de charger les entreprises.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isSuperAdmin) load();
  }, [isSuperAdmin, load]);

  async function handleCreate() {
    setSaving(true);
    try {
      await api.companies.create({
        name: form.name,
        code: form.code,
        contactEmail: form.contactEmail || undefined,
        phone: form.phone || undefined,
      });
      toast("Entreprise créée.", "success");
      setCreateOpen(false);
      setForm(EMPTY_FORM);
      load();
    } catch (err: any) {
      toast(err?.response?.data?.message ?? "Erreur lors de la création.", "error");
    } finally {
      setSaving(false);
    }
  }

  if (!isLoading && user && !isSuperAdmin) {
    return (
      <AppShell title="Entreprises">
        <div className="rounded-xl border border-border/60 bg-card p-8 text-center">
          <p className="text-sm font-medium text-foreground">Accès réservé</p>
          <p className="mt-1 text-xs text-muted-foreground">
            La vue multi-entreprises est réservée au super administrateur.
          </p>
        </div>
      </AppShell>
    );
  }

  const totals = overview?.totals;

  return (
    <AppShell title="Entreprises">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground">
          Chaque entreprise cliente regroupe ses shops, ses travailleurs et ses comptes.
        </p>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Actualiser
          </Button>
          <Button onClick={() => { setForm(EMPTY_FORM); setCreateOpen(true); }}>
            <Plus className="h-4 w-4" /> Nouvelle entreprise
          </Button>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-6 text-center">
          <p className="text-sm font-medium text-destructive">{error}</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={load}>Réessayer</Button>
        </div>
      ) : loading || !overview ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 sm:gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <Card key={i} className="animate-pulse">
              <CardContent className="h-[74px]" />
            </Card>
          ))}
        </div>
      ) : (
        <div className="space-y-4 sm:space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 sm:gap-4">
            <StatCard icon={Building2} label="Entreprises" value={totals?.companies ?? 0} />
            <StatCard icon={Store} label="Shops" value={totals?.shops ?? 0} />
            <StatCard icon={Users} label="Travailleurs" value={totals?.workers ?? 0} />
            <StatCard icon={Tablet} label="Tablettes" value={totals?.devices ?? 0} />
            <StatCard icon={CheckCircle2} label="Présents aujourd'hui" value={totals?.presentToday ?? 0} />
          </div>

          {overview.unassignedShops > 0 && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-xs text-amber-700 dark:text-amber-400">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {overview.unassignedShops} shop{overview.unassignedShops > 1 ? "s" : ""} ne {overview.unassignedShops > 1 ? "sont" : "est"} rattaché{overview.unassignedShops > 1 ? "s" : ""} à aucune entreprise.
                Ouvrez le détail d'une entreprise pour les rattacher.
              </span>
            </div>
          )}

          {overview.companies.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
                <Building2 className="h-10 w-10 text-muted-foreground/50" />
                <p className="text-sm text-muted-foreground">Aucune entreprise enregistrée.</p>
                <Button onClick={() => setCreateOpen(true)}>
                  <Plus className="h-4 w-4" /> Créer la première entreprise
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3 sm:gap-4">
              {overview.companies.map((c) => (
                <Link key={c.id} href={`/companies/${c.id}`} className="block">
                  <Card className="h-full transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:shadow-black/5">
                    <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
                      <div className="min-w-0">
                        <CardTitle className="truncate text-sm font-bold">{c.name}</CardTitle>
                        <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">{c.code}</p>
                      </div>
                      <Badge variant={c.status === "ACTIVE" ? "success" : "secondary"}>
                        {c.status === "ACTIVE" ? "Actif" : "Inactif"}
                      </Badge>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                        <Metric icon={Store} label="Shops" value={c.shopsCount} />
                        <Metric icon={Users} label="Travailleurs" value={c.workersCount} />
                        <Metric icon={Tablet} label="Tablettes" value={c.devicesCount} />
                        <Metric icon={Building2} label="Comptes" value={c.usersCount} />
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border/60 pt-3">
                        <Metric icon={CheckCircle2} label="Présents" value={c.presentToday} />
                        <Metric icon={Clock} label="Retards" value={c.lateToday} />
                      </div>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {c.contactEmail ?? "Aucun contact renseigné"}
                      </p>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Nouvelle entreprise">
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Nom *</Label>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex. Groupe Kossi" />
          </div>
          <div className="space-y-1.5">
            <Label>Code *</Label>
            <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="Ex. KOSSI" />
          </div>
          <div className="space-y-1.5">
            <Label>Email de contact</Label>
            <Input type="email" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} placeholder="contact@exemple.com" />
          </div>
          <div className="space-y-1.5">
            <Label>Téléphone</Label>
            <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+228 ..." />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Annuler</Button>
            <Button onClick={handleCreate} disabled={saving || !form.name || !form.code}>
              {saving ? "Création..." : "Créer"}
            </Button>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}

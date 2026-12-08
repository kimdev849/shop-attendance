"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Pencil, Plus, Store, Unlink } from "lucide-react";
import { AppShell } from "@/components/layout/shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TableSkeleton } from "@/components/ui/table-skeleton";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";

interface ShopRow {
  id: string;
  name: string;
  code: string;
  city?: string | null;
  status: string;
  workersCount: number;
  devicesCount: number;
  presentToday: number;
  lateToday: number;
  absentToday: number;
}

interface CompanyDetail {
  id: string;
  name: string;
  code: string;
  contactEmail?: string | null;
  phone?: string | null;
  status: "ACTIVE" | "INACTIVE";
  users: Array<{ id: string; email: string; role: string; isActive: boolean }>;
  shops: ShopRow[];
}

const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: "Super administrateur",
  ADMIN: "Administrateur",
  SHOP_MANAGER: "Gérant de shop",
  WORKER: "Travailleur",
};

export default function CompanyDetailPage() {
  const params = useParams<{ id: string }>();
  const companyId = params?.id as string;
  const router = useRouter();
  const { user, isLoading: authLoading } = useAuth();
  const { toast } = useToast();

  const [company, setCompany] = useState<CompanyDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({ name: "", code: "", contactEmail: "", phone: "", status: "ACTIVE" });
  const [saving, setSaving] = useState(false);

  const [allShops, setAllShops] = useState<Array<{ id: string; name: string; code: string }>>([]);
  const [shopToAttach, setShopToAttach] = useState("");

  const [allUsers, setAllUsers] = useState<Array<{ id: string; email: string; role: string; companyId?: string | null }>>([]);
  const [userToAttach, setUserToAttach] = useState("");

  const isSuperAdmin = user?.role === "SUPER_ADMIN";

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.companies.get(companyId);
      setCompany(data);
      setError(null);
    } catch (err: any) {
      setError(err?.response?.data?.message ?? "Impossible de charger cette entreprise.");
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  const loadShops = useCallback(async () => {
    try {
      const { data } = await api.shops.list({ limit: 200 });
      setAllShops(data?.data ?? []);
    } catch {
      /* le sélecteur de rattachement reste vide, la page reste utilisable */
    }
  }, []);

  const loadUsers = useCallback(async () => {
    try {
      const { data } = await api.users.list({ limit: 200 });
      setAllUsers(data?.data ?? []);
    } catch {
      /* idem : section comptes vide */
    }
  }, []);

  useEffect(() => {
    if (isSuperAdmin) {
      load();
      loadShops();
      loadUsers();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [isSuperAdmin, authLoading, load, loadShops, loadUsers]);

  function openEdit() {
    if (!company) return;
    setEditForm({
      name: company.name,
      code: company.code,
      contactEmail: company.contactEmail ?? "",
      phone: company.phone ?? "",
      status: company.status,
    });
    setEditOpen(true);
  }

  async function handleEdit() {
    setSaving(true);
    try {
      await api.companies.update(companyId, {
        name: editForm.name,
        code: editForm.code,
        contactEmail: editForm.contactEmail || undefined,
        phone: editForm.phone || undefined,
        status: editForm.status,
      });
      toast("Entreprise modifiée.", "success");
      setEditOpen(false);
      load();
    } catch (err: any) {
      toast(err?.response?.data?.message ?? "Erreur.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function attachShop() {
    if (!shopToAttach) return;
    setSaving(true);
    try {
      await api.shops.update(shopToAttach, { companyId });
      toast("Shop rattaché à l'entreprise.", "success");
      setShopToAttach("");
      load();
    } catch (err: any) {
      toast(err?.response?.data?.message ?? "Erreur.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function attachUser() {
    if (!userToAttach) return;
    setSaving(true);
    try {
      await api.users.update(userToAttach, { companyId });
      toast("Compte rattaché à l'entreprise.", "success");
      setUserToAttach("");
      load();
      loadUsers();
    } catch (err: any) {
      toast(err?.response?.data?.message ?? "Erreur.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function detachUser(user: { id: string; email: string }) {
    setSaving(true);
    try {
      await api.users.update(user.id, { companyId: null });
      toast(`Le compte ${user.email} est détaché de l'entreprise.`, "success");
      load();
      loadUsers();
    } catch (err: any) {
      toast(err?.response?.data?.message ?? "Erreur.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function detachShop(shop: ShopRow) {
    setSaving(true);
    try {
      await api.shops.update(shop.id, { companyId: null });
      toast(`« ${shop.name} » retiré de l'entreprise.`, "success");
      load();
    } catch (err: any) {
      toast(err?.response?.data?.message ?? "Erreur.", "error");
    } finally {
      setSaving(false);
    }
  }

  if (!authLoading && user && !isSuperAdmin) {
    return (
      <AppShell title="Entreprise">
        <div className="rounded-xl border border-border/60 bg-card p-8 text-center">
          <p className="text-sm font-medium text-foreground">Accès réservé</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Cette page est réservée au super administrateur.
          </p>
        </div>
      </AppShell>
    );
  }

  const attachable = allShops.filter(
    (s) => !company?.shops.some((cs) => cs.id === s.id),
  );
  const attachableUsers = allUsers.filter(
    (u) => u.companyId !== companyId && u.role !== "SUPER_ADMIN",
  );

  return (
    <AppShell title={company?.name ?? "Entreprise"}>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Link href="/companies" className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-3.5 w-3.5" /> Toutes les entreprises
        </Link>
        {company && (
          <Button variant="outline" size="sm" onClick={openEdit}>
            <Pencil className="h-3.5 w-3.5" /> Modifier
          </Button>
        )}
      </div>

      {error ? (
        <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-6 text-center">
          <p className="text-sm font-medium text-destructive">{error}</p>
          <div className="mt-3 flex justify-center gap-2">
            <Button variant="outline" size="sm" onClick={load}>Réessayer</Button>
            <Button variant="ghost" size="sm" onClick={() => router.push("/companies")}>Retour</Button>
          </div>
        </div>
      ) : loading || !company ? (
        <Card><TableSkeleton rows={6} columns={6} /></Card>
      ) : (
        <div className="space-y-4 sm:space-y-6">
          <Card>
            <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="truncate text-lg font-bold tracking-tight">{company.name}</h2>
                  <Badge variant={company.status === "ACTIVE" ? "success" : "secondary"}>
                    {company.status === "ACTIVE" ? "Actif" : "Inactif"}
                  </Badge>
                </div>
                <p className="mt-0.5 font-mono text-xs text-muted-foreground">{company.code}</p>
              </div>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-xs text-muted-foreground">
                <span>{company.contactEmail ?? "Aucun email de contact"}</span>
                <span>{company.phone ?? "Aucun téléphone"}</span>
                <span>{company.users.length} compte{company.users.length > 1 ? "s" : ""}</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-col gap-2 pb-3 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle className="text-xs font-semibold uppercase tracking-wider">
                Shops ({company.shops.length})
              </CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={shopToAttach}
                  onChange={(e) => setShopToAttach(e.target.value)}
                  className="h-8 w-56 text-xs"
                >
                  <option value="">Rattacher un shop…</option>
                  {attachable.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.code})</option>
                  ))}
                </Select>
                <Button size="sm" onClick={attachShop} disabled={!shopToAttach || saving}>
                  <Plus className="h-3.5 w-3.5" /> Rattacher
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {company.shops.length === 0 ? (
                <div className="flex flex-col items-center gap-2 p-10 text-center">
                  <Store className="h-8 w-8 text-muted-foreground/50" />
                  <p className="text-sm text-muted-foreground">
                    Aucun shop rattaché à cette entreprise.
                  </p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Shop</TableHead>
                      <TableHead>Ville</TableHead>
                      <TableHead>Employés</TableHead>
                      <TableHead>Tablettes</TableHead>
                      <TableHead>Aujourd'hui</TableHead>
                      <TableHead>Statut</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {company.shops.map((s) => (
                      <TableRow key={s.id}>
                        <TableCell>
                          <Link href={`/shops/${s.id}`} className="font-medium hover:underline">{s.name}</Link>
                          <span className="ml-2 font-mono text-[11px] text-muted-foreground">{s.code}</span>
                        </TableCell>
                        <TableCell>{s.city ?? "—"}</TableCell>
                        <TableCell className="tabular-nums">{s.workersCount}</TableCell>
                        <TableCell className="tabular-nums">{s.devicesCount}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {s.presentToday} présent{s.presentToday > 1 ? "s" : ""} · {s.lateToday} retard{s.lateToday > 1 ? "s" : ""}
                        </TableCell>
                        <TableCell><StatusBadge status={s.status} /></TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => detachShop(s)}
                            disabled={saving}
                            title="Retirer de l'entreprise"
                          >
                            <Unlink className="h-3.5 w-3.5" /> Retirer
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-col gap-2 pb-3 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle className="text-xs font-semibold uppercase tracking-wider">
                Comptes ({company.users.length})
              </CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={userToAttach}
                  onChange={(e) => setUserToAttach(e.target.value)}
                  className="h-8 w-64 text-xs"
                >
                  <option value="">Rattacher un compte…</option>
                  {attachableUsers.map((u) => (
                    <option key={u.id} value={u.id}>{u.email}</option>
                  ))}
                </Select>
                <Button size="sm" onClick={attachUser} disabled={!userToAttach || saving}>
                  <Plus className="h-3.5 w-3.5" /> Rattacher
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {company.users.length === 0 ? (
                <p className="p-6 text-center text-sm text-muted-foreground">
                  Aucun compte rattaché à cette entreprise.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Email</TableHead>
                      <TableHead>Rôle</TableHead>
                      <TableHead>Statut</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {company.users.map((u) => (
                      <TableRow key={u.id}>
                        <TableCell className="font-medium">{u.email}</TableCell>
                        <TableCell className="text-xs">{ROLE_LABELS[u.role] ?? u.role}</TableCell>
                        <TableCell>
                          <Badge variant={u.isActive ? "success" : "secondary"}>
                            {u.isActive ? "Actif" : "Inactif"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => detachUser(u)}
                            disabled={saving}
                            title="Détacher de l'entreprise"
                          >
                            <Unlink className="h-3.5 w-3.5" /> Détacher
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Modifier l'entreprise">
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Nom *</Label>
            <Input value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Code *</Label>
            <Input value={editForm.code} onChange={(e) => setEditForm({ ...editForm, code: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Email de contact</Label>
            <Input type="email" value={editForm.contactEmail} onChange={(e) => setEditForm({ ...editForm, contactEmail: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Téléphone</Label>
            <Input value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label>Statut</Label>
            <Select value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}>
              <option value="ACTIVE">Actif</option>
              <option value="INACTIVE">Inactif</option>
            </Select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setEditOpen(false)}>Annuler</Button>
            <Button onClick={handleEdit} disabled={saving || !editForm.name || !editForm.code}>
              {saving ? "Enregistrement..." : "Enregistrer"}
            </Button>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}

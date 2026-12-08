import { Injectable, NotFoundException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service";

/** Identité minimale de l'appelant, issue du JWT (voir JwtStrategy). */
export interface ScopeActor {
  userId: string;
  role: string;
  companyId?: string | null;
}

/**
 * Périmètre de données d'un utilisateur du dashboard.
 *
 * SUPER_ADMIN (support éditeur) voit tout. Les autres rôles sont cloisonnés
 * à leur entreprise :
 *   - ADMIN        : tous les shops de son entreprise ;
 *   - SHOP_MANAGER : les shops dont il est le gérant ;
 *   - WORKER       : le shop auquel il est rattaché.
 *
 * Un ADMIN sans entreprise ne voit rien : c'est volontaire (plutôt une liste
 * vide qu'une fuite de données), il doit être rattaché par le SUPER_ADMIN.
 */
@Injectable()
export class TenantService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Shops accessibles à l'appelant.
   * `null` = aucune restriction (SUPER_ADMIN).
   */
  async accessibleShopIds(actor?: ScopeActor): Promise<string[] | null> {
    if (!actor || actor.role === UserRole.SUPER_ADMIN) return null;

    if (actor.role === UserRole.ADMIN) {
      if (!actor.companyId) return [];
      const shops = await this.prisma.shop.findMany({
        where: { companyId: actor.companyId },
        select: { id: true },
      });
      return shops.map((s) => s.id);
    }

    if (actor.role === UserRole.SHOP_MANAGER) {
      const shops = await this.prisma.shop.findMany({
        where: { managerId: actor.userId },
        select: { id: true },
      });
      return shops.map((s) => s.id);
    }

    if (actor.role === UserRole.WORKER) {
      const worker = await this.prisma.worker.findFirst({
        where: { userId: actor.userId },
        select: { shopId: true },
      });
      return worker?.shopId ? [worker.shopId] : [];
    }

    // Rôle inconnu : aucun accès.
    return [];
  }

  /**
   * Fragment de filtre Prisma sur un champ shopId (`shopId` par défaut).
   * Retourne `{}` pour le SUPER_ADMIN (aucune restriction), sinon
   * `{ shopId: { in: [...] } }` — y compris une liste vide, qui ne renvoie rien.
   */
  async shopFilter(actor?: ScopeActor, field = "shopId"): Promise<Record<string, any>> {
    const shopIds = await this.accessibleShopIds(actor);
    if (shopIds === null) return {};
    return { [field]: { in: shopIds } };
  }

  /** Vrai si le shop est dans le périmètre (null = toutes les entreprises). */
  async canAccessShop(actor: ScopeActor | undefined, shopId?: string | null): Promise<boolean> {
    const shopIds = await this.accessibleShopIds(actor);
    if (shopIds === null) return true;
    if (!shopId) return false;
    return shopIds.includes(shopId);
  }

  /**
   * Lève un 404 (et non 403) quand la ressource est hors périmètre : on ne
   * révèle pas l'existence des shops d'une autre entreprise.
   */
  async assertShopAccess(actor: ScopeActor | undefined, shopId?: string | null): Promise<void> {
    const allowed = await this.canAccessShop(actor, shopId);
    if (!allowed) {
      throw new NotFoundException("Ressource introuvable.");
    }
  }

  /**
   * Filtre de cloisonnement sur les comptes (User.companyId).
   * `{}` pour le SUPER_ADMIN, sinon `{ companyId: { in: [...] } }`.
   */
  companyFilter(actor?: ScopeActor): Record<string, any> {
    if (!actor || actor.role === UserRole.SUPER_ADMIN) return {};
    return { companyId: { in: actor.companyId ? [actor.companyId] : [] } };
  }
}

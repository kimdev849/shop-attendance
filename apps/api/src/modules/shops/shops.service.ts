import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { ShopStatus, UserRole } from "@prisma/client";
import { ScopeActor, TenantService } from "../../common/tenant/tenant.service";
import { AuditService } from "../audit/audit.service";
import { ShopsRepository } from "./shops.repository";
import { CreateShopDto } from "./dto/create-shop.dto";
import { UpdateShopDto } from "./dto/update-shop.dto";
import { ShopQueryParams } from "./types/shops.types";

@Injectable()
export class ShopsService {
  constructor(
    private readonly repository: ShopsRepository,
    private readonly auditService: AuditService,
    private readonly tenant: TenantService,
  ) {}

  async create(dto: CreateShopDto, actor?: ScopeActor) {
    const existing = await this.repository.findByCode(dto.code);
    if (existing) {
      throw new NotFoundException("Un shop avec ce code existe déjà.");
    }

    // Un ADMIN crée toujours dans son entreprise : le companyId fourni par le
    // client est ignoré pour éviter tout changement de périmètre.
    const isSuperAdmin = actor?.role === UserRole.SUPER_ADMIN;
    const companyId = isSuperAdmin ? dto.companyId ?? null : actor?.companyId ?? null;
    if (actor && !isSuperAdmin && !companyId) {
      throw new BadRequestException(
        "Votre compte n'est rattaché à aucune entreprise. Contactez le support.",
      );
    }

    const shop = await this.repository.create({ ...dto, companyId });
    await this.auditService.log({
      userId: actor?.userId,
      action: "SHOP_CREATED",
      entity: "Shop",
      entityId: shop.id,
      metadata: { name: shop.name, code: shop.code },
    });
    return shop;
  }

  async findAll(params: ShopQueryParams, actor?: ScopeActor) {
    const { search, status, page = 1, limit = 20, sortBy, sortOrder = 'asc' } = params;

    // Cloisonnement : un ADMIN ne liste que les shops de son entreprise.
    const where: any = await this.tenant.shopFilter(actor, "id");
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { code: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (status) {
      where.status = status;
    }

    const allowedSortFields: Record<string, any> = {
      name: { name: sortOrder },
      code: { code: sortOrder },
      status: { status: sortOrder },
      createdAt: { createdAt: sortOrder },
    };

    const orderBy = allowedSortFields[sortBy ?? ''] ?? { name: 'asc' };

    const [data, total] = await Promise.all([
      this.repository.findMany({ where, orderBy, skip: (page - 1) * limit, take: limit }),
      this.repository.count(where),
    ]);

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async findOne(id: string, actor?: ScopeActor) {
    const shop = await this.repository.findByIdWithRelations(id);
    if (!shop) throw new NotFoundException("Shop introuvable.");
    await this.tenant.assertShopAccess(actor, shop.id);
    return shop;
  }

  async update(id: string, dto: UpdateShopDto, actor?: ScopeActor) {
    await this.ensureExists(id, actor);

    // Seul le SUPER_ADMIN peut déplacer un shop d'une entreprise à une autre.
    const data: any = { ...dto };
    if (actor && actor.role !== UserRole.SUPER_ADMIN) {
      delete data.companyId;
    }
    const shop = await this.repository.update(id, data);
    await this.auditService.log({
      userId: actor?.userId,
      action: "SHOP_UPDATED",
      entity: "Shop",
      entityId: id,
      metadata: { name: shop.name, code: shop.code, ...dto },
    });
    return shop;
  }

  private async ensureExists(id: string, actor?: ScopeActor) {
    const shop = await this.repository.findById(id);
    if (!shop) throw new NotFoundException("Shop introuvable.");
    await this.tenant.assertShopAccess(actor, shop.id);
    return shop;
  }

  async getStats(id: string, actor?: ScopeActor) {
    const shop = await this.ensureExists(id, actor);
    const workers = await this.repository.findMany({ where: { id } });
    return { shop, stats: { totalWorkers: workers.length } };
  }

  async activate(id: string, actor?: ScopeActor) {
    await this.ensureExists(id, actor);
    const shop = await this.repository.update(id, { status: ShopStatus.ACTIVE });
    await this.auditService.log({
      userId: actor?.userId,
      action: "SHOP_ACTIVATED",
      entity: "Shop",
      entityId: id,
      metadata: { name: shop.name, code: shop.code },
    });
    return shop;
  }

  async deactivate(id: string, actor?: ScopeActor) {
    await this.ensureExists(id, actor);
    const shop = await this.repository.update(id, { status: ShopStatus.INACTIVE });
    await this.auditService.log({
      userId: actor?.userId,
      action: "SHOP_DEACTIVATED",
      entity: "Shop",
      entityId: id,
      metadata: { name: shop.name, code: shop.code },
    });
    return shop;
  }
}

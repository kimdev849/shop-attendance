import { Injectable } from "@nestjs/common";
import { ScopeActor, TenantService } from "../../common/tenant/tenant.service";
import { AuditRepository } from "./audit.repository";

@Injectable()
export class AuditService {
  constructor(
    private readonly repository: AuditRepository,
    private readonly tenant: TenantService,
  ) {}

  async log(params: {
    userId?: string;
    action: string;
    entity: string;
    entityId?: string;
    metadata?: any;
  }) {
    return this.repository.create(params);
  }

  async findAll(params: {
    userId?: string;
    action?: string;
    entity?: string;
    page?: number;
    limit?: number;
  }, actor?: ScopeActor) {
    const { userId, action, entity, page = 1, limit = 50 } = params;

    const where: any = {};
    // Le SUPER_ADMIN (support) voit tout le journal. Pour un ADMIN, les
    // actions du compte support ne sont pas exposées et le périmètre est
    // limité aux comptes de son entreprise.
    if (actor?.role !== "SUPER_ADMIN") {
      where.user = {
        role: { not: "SUPER_ADMIN" },
        ...this.tenant.companyFilter(actor),
      };
    }
    if (userId) where.userId = userId;
    if (action) where.action = action;
    if (entity) where.entity = entity;

    const [data, total] = await Promise.all([
      this.repository.findMany({ where, skip: (page - 1) * limit, take: limit }),
      this.repository.count(where),
    ]);

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }
}

import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { NotificationType, PenaltyStatus } from "@prisma/client";
import { ScopeActor, TenantService } from "../../common/tenant/tenant.service";
import { AuditService } from "../audit/audit.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PenaltiesRepository } from "./penalties.repository";
import { PenaltyQueryParams } from "./types/penalties.types";

@Injectable()
export class PenaltiesService {
  constructor(
    private readonly repository: PenaltiesRepository,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly tenant: TenantService,
  ) {}

  async findAll(params: PenaltyQueryParams, actor?: ScopeActor) {
    const { search, status, workerId, shopId, page = 1, limit = 20, sortBy, sortOrder = 'desc' } = params;

    const scope = await this.tenant.shopFilter(actor, 'shopId');
    const where: any = {
      status: status ?? undefined,
      workerId: workerId ?? undefined,
    };

    if (scope.shopId) {
      where.worker = { ...where.worker, shopId: scope.shopId };
    } else if (shopId) {
      where.worker = { ...where.worker, shopId };
    }

    if (search) {
      where.worker = {
        ...where.worker,
        OR: [
          { firstName: { contains: search, mode: 'insensitive' } },
          { lastName: { contains: search, mode: 'insensitive' } },
          { employeeNumber: { contains: search, mode: 'insensitive' } },
        ],
      };
    }

    const allowedSortFields: Record<string, any> = {
      createdAt: { createdAt: sortOrder },
      amount: { amount: sortOrder },
      status: { status: sortOrder },
    };

    const orderBy = allowedSortFields[sortBy ?? ''] ?? { createdAt: 'desc' };

    const [data, total] = await Promise.all([
      this.repository.findMany({ where, orderBy, skip: (page - 1) * limit, take: limit }),
      this.repository.count(where),
    ]);

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  /** Entreprise du shop du travailleur pénalisé (destinataires ciblés). */
  private async companyIdFor(penalty: any): Promise<string | null> {
    const shopId = penalty?.worker?.shopId;
    if (!shopId) return null;
    return (await this.repository.shopCompanyId(shopId)) ?? null;
  }

  async findOne(id: string, actor?: ScopeActor) {
    const penalty = await this.repository.findById(id);
    if (!penalty) throw new NotFoundException("Pénalité introuvable.");
    await this.tenant.assertShopAccess(actor, (penalty as any).worker?.shopId);
    return penalty;
  }

  async approve(id: string, actor: ScopeActor) {
    const penalty = await this.findOne(id, actor);
    const actorUserId = actor.userId;
    if (penalty.status !== PenaltyStatus.PENDING) {
      throw new BadRequestException("Seule une pénalité EN ATTENTE peut être approuvée.");
    }
    const updated = await this.repository.update(id, {
      status: PenaltyStatus.APPROVED,
      approvedBy: actorUserId,
      approvedAt: new Date(),
    });
    await this.auditService.log({
      userId: actorUserId,
      action: "PENALTY_APPROVED",
      entity: "Penalty",
      entityId: id,
      metadata: {
        amount: penalty.amount,
        employeeNumber: (penalty as any).worker?.employeeNumber,
        firstName: (penalty as any).worker?.firstName,
        lastName: (penalty as any).worker?.lastName,
      },
    });
    const workerLabel = (penalty as any).worker
      ? `${(penalty as any).worker.firstName} ${(penalty as any).worker.lastName}`
      : "un travailleur";
    await this.notificationsService.notifyAdmins({
      type: NotificationType.PENALTY,
      title: "Pénalité approuvée",
      message: `La pénalité de ${penalty.amount} FCFA de ${workerLabel} a été approuvée.`,
      entity: "Penalty",
      entityId: id,
      companyId: await this.companyIdFor(penalty),
    });
    return updated;
  }

  async reject(id: string, actor: ScopeActor) {
    const penalty = await this.findOne(id, actor);
    const actorUserId = actor.userId;
    if (penalty.status !== PenaltyStatus.PENDING) {
      throw new BadRequestException("Seule une pénalité EN ATTENTE peut être rejetée.");
    }
    const updated = await this.repository.update(id, {
      status: PenaltyStatus.REJECTED,
      approvedBy: actorUserId,
      approvedAt: new Date(),
    });
    await this.auditService.log({
      userId: actorUserId,
      action: "PENALTY_REJECTED",
      entity: "Penalty",
      entityId: id,
      metadata: {
        amount: penalty.amount,
        employeeNumber: (penalty as any).worker?.employeeNumber,
        firstName: (penalty as any).worker?.firstName,
        lastName: (penalty as any).worker?.lastName,
      },
    });
    const workerLabel = (penalty as any).worker
      ? `${(penalty as any).worker.firstName} ${(penalty as any).worker.lastName}`
      : "un travailleur";
    await this.notificationsService.notifyAdmins({
      type: NotificationType.PENALTY,
      title: "Pénalité rejetée",
      message: `La pénalité de ${penalty.amount} FCFA de ${workerLabel} a été rejetée.`,
      entity: "Penalty",
      entityId: id,
      companyId: await this.companyIdFor(penalty),
    });
    return updated;
  }

  async cancel(id: string, actor: ScopeActor) {
    const penalty = await this.findOne(id, actor);
    const actorUserId = actor.userId;
    if (penalty.status === PenaltyStatus.CANCELLED) {
      throw new BadRequestException("Cette pénalité est déjà annulée.");
    }
    const updated = await this.repository.update(id, {
      status: PenaltyStatus.CANCELLED,
    });
    await this.auditService.log({
      userId: actorUserId,
      action: "PENALTY_CANCELLED",
      entity: "Penalty",
      entityId: id,
      metadata: {
        amount: penalty.amount,
        employeeNumber: (penalty as any).worker?.employeeNumber,
        firstName: (penalty as any).worker?.firstName,
        lastName: (penalty as any).worker?.lastName,
      },
    });
    const workerLabel = (penalty as any).worker
      ? `${(penalty as any).worker.firstName} ${(penalty as any).worker.lastName}`
      : "un travailleur";
    await this.notificationsService.notifyAdmins({
      type: NotificationType.PENALTY,
      title: "Pénalité annulée",
      message: `La pénalité de ${penalty.amount} FCFA de ${workerLabel} a été annulée.`,
      entity: "Penalty",
      entityId: id,
      companyId: await this.companyIdFor(penalty),
    });
    return updated;
  }
}

import { Injectable, NotFoundException } from "@nestjs/common";
import { NotificationType } from "@prisma/client";
import { ScopeActor, TenantService } from "../../common/tenant/tenant.service";
import { AuditService } from "../audit/audit.service";
import { NotificationsService } from "../notifications/notifications.service";
import { AbsencesRepository } from "./absences.repository";

@Injectable()
export class AbsencesService {
  constructor(
    private readonly repository: AbsencesRepository,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly tenant: TenantService,
  ) {}

  async findAll(params: {
    search?: string;
    status?: string;
    workerId?: string;
    shopId?: string;
    page?: number;
    limit?: number;
    sortBy?: string;
    sortOrder?: string;
  }, actor?: ScopeActor) {
    const { search, status, workerId, shopId, page = 1, limit = 20 } = params;

    // Le filtre porte sur le shop du travailleur pour rester homogène avec
    // les autres modules (le champ Absence.shopId peut être vide sur les
    // anciennes lignes).
    const scope = await this.tenant.shopFilter(actor, 'shopId');
    const where: any = {};
    if (status) where.status = status;
    if (workerId) where.workerId = workerId;
    if (scope.shopId) {
      where.worker = { shopId: scope.shopId };
    } else if (shopId) {
      where.worker = { shopId };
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

    const [data, total] = await Promise.all([
      this.repository.findMany({ where, skip: (page - 1) * limit, take: limit }),
      this.repository.count(where),
    ]);

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async findOne(id: string, actor?: ScopeActor) {
    const absence = await this.repository.findById(id);
    if (!absence) throw new NotFoundException("Absence introuvable.");
    await this.tenant.assertShopAccess(actor, absence.shopId);
    return absence;
  }

  async create(data: { workerId: string; date: Date | string; reason?: string }, actor?: ScopeActor) {
    const worker = await this.repository.findWorkerById(data.workerId);
    if (!worker) throw new NotFoundException("Travailleur introuvable.");
    await this.tenant.assertShopAccess(actor, worker.shopId);

    const absence = await this.repository.create({
      workerId: data.workerId,
      shopId: worker.shopId ?? undefined,
      date: typeof data.date === "string" ? new Date(data.date) : data.date,
      reason: data.reason,
    });
    await this.auditService.log({
      userId: actor?.userId,
      action: "ABSENCE_CREATED",
      entity: "Absence",
      entityId: absence.id,
      metadata: { workerId: data.workerId, date: data.date },
    });
    return absence;
  }

  async validate(id: string, actor: ScopeActor) {
    const absence = await this.findOne(id, actor);
    const updated = await this.repository.update(id, { status: "VALIDATED" });
    await this.auditService.log({
      userId: actor?.userId,
      action: "ABSENCE_VALIDATED",
      entity: "Absence",
      entityId: id,
      metadata: { workerId: absence.workerId },
    });
    await this.notificationsService.notifyAdmins({
      type: NotificationType.ABSENCE,
      title: "Absence validée",
      message: `L'absence de ${absence.worker.firstName} ${absence.worker.lastName} du ${new Date(absence.date).toLocaleDateString("fr-FR")} a été validée.`,
      entity: "Absence",
      entityId: id,
      companyId: await this.companyIdForAbsence(absence),
    });
    return updated;
  }

  async reject(id: string, actor: ScopeActor) {
    const absence = await this.findOne(id, actor);
    const updated = await this.repository.update(id, { status: "REJECTED" });
    await this.auditService.log({
      userId: actor?.userId,
      action: "ABSENCE_REJECTED",
      entity: "Absence",
      entityId: id,
      metadata: { workerId: absence.workerId },
    });
    await this.notificationsService.notifyAdmins({
      type: NotificationType.ABSENCE,
      title: "Absence rejetée",
      message: `L'absence de ${absence.worker.firstName} ${absence.worker.lastName} du ${new Date(absence.date).toLocaleDateString("fr-FR")} a été rejetée.`,
      entity: "Absence",
      entityId: id,
      companyId: await this.companyIdForAbsence(absence),
    });
    return updated;
  }

  /** Entreprise du travailleur concerné, pour cibler les bons admins. */
  private async companyIdForAbsence(absence: any): Promise<string | null> {
    const worker = await this.repository.findWorkerById(absence.workerId);
    if (!worker?.shopId) return null;
    return (await this.repository.shopCompanyId(worker.shopId)) ?? null;
  }

  async update(id: string, dto: any, actor?: ScopeActor) {
    const absence = await this.findOne(id, actor);
    const updated = await this.repository.update(id, dto);
    await this.auditService.log({
      userId: actor?.userId,
      action: "ABSENCE_UPDATED",
      entity: "Absence",
      entityId: id,
      metadata: { workerId: absence.workerId, ...dto },
    });
    return updated;
  }
}

import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";

/**
 * Repository responsible for all database operations related to Dashboard stats.
 * Service → Repository → Prisma → Database
 */
@Injectable()
export class DashboardRepository {
  constructor(private readonly prisma: PrismaService) {}

  // `shopFilter` est déjà calculé par le TenantService : `{}` pour le
  // SUPER_ADMIN, `{ shopId: { in: [...] } }` sinon.

  /** `shopIds` = `null` (toutes les entreprises) ou la liste autorisée. */
  async countShops(shopIds: string[] | null) {
    return this.prisma.shop.count({
      where: {
        status: "ACTIVE",
        ...(shopIds === null ? {} : { id: { in: shopIds } }),
      },
    });
  }

  async countWorkers(shopFilter: Record<string, any> = {}) {
    return this.prisma.worker.count({ where: { ...shopFilter, status: "ACTIVE" } });
  }

  async countTodayAttendance(status?: string, shopFilter: Record<string, any> = {}) {
    const today = new Date();
    const startOfDay = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
    const endOfDay = new Date(startOfDay);
    endOfDay.setUTCDate(endOfDay.getUTCDate() + 1);

    return this.prisma.attendance.count({
      where: {
        ...shopFilter,
        attendanceDate: { gte: startOfDay, lt: endOfDay },
        status: status as any,
      },
    });
  }

  async sumPendingPenalties(shopFilter: Record<string, any> = {}) {
    const result = await this.prisma.penalty.aggregate({
      where: { status: "PENDING", worker: { ...shopFilter } },
      _sum: { amount: true },
    });
    return result._sum.amount ?? 0;
  }

  async sumApprovedPenalties(shopFilter: Record<string, any> = {}) {
    const result = await this.prisma.penalty.aggregate({
      where: { status: "APPROVED", worker: { ...shopFilter } },
      _sum: { amount: true },
    });
    return result._sum.amount ?? 0;
  }

  async countDevices(shopFilter: Record<string, any> = {}) {
    try {
      return await this.prisma.device.count({ where: { ...shopFilter } });
    } catch {
      return 0;
    }
  }
}

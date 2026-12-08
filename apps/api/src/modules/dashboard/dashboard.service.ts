import { Injectable, Logger } from "@nestjs/common";
import { ScopeActor, TenantService } from "../../common/tenant/tenant.service";
import { DashboardRepository } from "./dashboard.repository";

@Injectable()
export class DashboardService {
  private readonly logger = new Logger(DashboardService.name);

  constructor(
    private readonly repository: DashboardRepository,
    private readonly tenant: TenantService,
  ) {}

  async getStats(actor?: ScopeActor) {
    try {
      // Toutes les statistiques sont limitées aux shops de l'entreprise.
      const shopIds = await this.tenant.accessibleShopIds(actor);
      const shopFilter = await this.tenant.shopFilter(actor, "shopId");
      const [totalShops, totalWorkers, totalDevices, presentToday, lateToday, absentToday, totalPenaltiesAmountPending, totalPenaltiesAmountApproved] =
        await Promise.all([
          this.repository.countShops(shopIds),
          this.repository.countWorkers(shopFilter),
          this.repository.countDevices(shopFilter),
          this.repository.countTodayAttendance("ON_TIME", shopFilter),
          this.repository.countTodayAttendance("LATE", shopFilter),
          this.repository.countTodayAttendance("ABSENT", shopFilter),
          this.repository.sumPendingPenalties(shopFilter),
          this.repository.sumApprovedPenalties(shopFilter),
        ]);

      return {
        totalShops,
        totalWorkers,
        totalDevices,
        presentToday,
        lateToday,
        absentToday,
        totalPenaltiesAmountPending,
        totalPenaltiesAmountApproved,
      };
    } catch (err: any) {
      this.logger.error(`getStats failed: ${err?.message}`);
      return {
        totalShops: 0,
        totalWorkers: 0,
        totalDevices: 0,
        presentToday: 0,
        lateToday: 0,
        absentToday: 0,
        totalPenaltiesAmountPending: 0,
        totalPenaltiesAmountApproved: 0,
      };
    }
  }

  async getAttendanceByShop() {
    // TODO: Implement attendance aggregation by shop
    return [];
  }

  async getDailyTrend(days: number = 7) {
    // TODO: Implement daily trend data
    return [];
  }
}

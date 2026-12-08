import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { UserRole } from "@prisma/client";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { RolesGuard } from "../../common/guards/roles.guard";
import { ScopeActor } from "../../common/tenant/tenant.service";
import { DashboardService } from "./dashboard.service";

@ApiTags("dashboard")
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles(UserRole.ADMIN, UserRole.SHOP_MANAGER)
@Controller({ path: "dashboard", version: "1" })
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get("stats")
  getStats(@CurrentUser() actor: ScopeActor) {
    return this.dashboardService.getStats(actor);
  }

  @Get("attendance-by-shop")
  getAttendanceByShop() {
    return this.dashboardService.getAttendanceByShop();
  }

  @Get("daily-trend")
  getDailyTrend(@Query("days") days?: string) {
    return this.dashboardService.getDailyTrend(days ? Number(days) : undefined);
  }
}

import { Controller, Get, Header, Query, Res, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { Response } from "express";
import { UserRole } from "@prisma/client";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { RolesGuard } from "../../common/guards/roles.guard";
import { ScopeActor, TenantService } from "../../common/tenant/tenant.service";
import { ReportsService } from "./reports.service";

@ApiTags("reports")
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles(UserRole.ADMIN, UserRole.SHOP_MANAGER)
@Controller({ path: "reports", version: "1" })
export class ReportsController {
  constructor(
    private readonly reportsService: ReportsService,
    private readonly tenant: TenantService,
  ) {}

  @Get("attendance")
  async attendance(
    @CurrentUser() actor: ScopeActor,
    @Query("from") from: string,
    @Query("to") to: string,
    @Query("shopId") shopId?: string,
    @Query("workerId") workerId?: string,
    @Query("format") format: "json" | "excel" = "json",
    @Res({ passthrough: true }) res?: Response,
  ) {
    const shopIds = await this.tenant.accessibleShopIds(actor);
    const rows = await this.reportsService.attendanceReport({ from, to, shopId, workerId }, shopIds);
    if (format === "excel") {
      const flat = this.reportsService.flattenAttendanceForExport(rows);
      const buffer = await this.reportsService.toExcelWorkbook([
        { name: "Pointages", rows: flat },
      ]);
      res?.set({
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="rapport-pointages-${from}-${to}.xlsx"`,
      });
      return buffer;
    }
    return rows;
  }

  /**
   * Exporte TOUS les rapports dans un seul classeur Excel
   * (une feuille par type de rapport : Pointages, Retards, Absences, Pénalités).
   */
  @Get("export")
  async exportAll(
    @CurrentUser() actor: ScopeActor,
    @Query("from") from: string,
    @Query("to") to: string,
    @Query("shopId") shopId?: string,
    @Res({ passthrough: true }) res?: Response,
  ) {
    const shopIds = await this.tenant.accessibleShopIds(actor);
    const [attendance, lateness, absences, penalties] = await Promise.all([
      this.reportsService.attendanceReport({ from, to, shopId }, shopIds),
      this.reportsService.latenessReport({ from, to, shopId }, shopIds),
      this.reportsService.absencesReport({ from, to, shopId }),
      this.reportsService.penaltiesReport({ from, to, shopId }, shopIds),
    ]);

    const buffer = await this.reportsService.toExcelWorkbook([
      { name: "Pointages", rows: this.reportsService.flattenAttendanceForExport(attendance) },
      { name: "Retards", rows: this.reportsService.flattenAttendanceForExport(lateness.filter((r: any) => (r.latenessMinutes ?? 0) > 0)) },
      { name: "Absences", rows: absences as any[] },
      { name: "Pénalités", rows: this.reportsService.flattenPenaltiesForExport(penalties) },
    ]);

    res?.set({
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="rapports-${from}-${to}.xlsx"`,
    });
    return buffer;
  }
}

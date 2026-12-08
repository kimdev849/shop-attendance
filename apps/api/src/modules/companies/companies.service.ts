import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { AuditService } from "../audit/audit.service";
import { CompaniesRepository } from "./companies.repository";
import { CreateCompanyDto } from "./dto/create-company.dto";
import { UpdateCompanyDto } from "./dto/update-company.dto";

/** Compteurs d'une journée pour une entreprise (ou un shop). */
interface DayCounts {
  presentToday: number;
  lateToday: number;
  absentToday: number;
}

const EMPTY_DAY: DayCounts = { presentToday: 0, lateToday: 0, absentToday: 0 };

@Injectable()
export class CompaniesService {
  constructor(
    private readonly repository: CompaniesRepository,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Vue d'ensemble du SUPER_ADMIN : toutes les entreprises clientes avec
   * leurs volumes (shops, travailleurs, tablettes, comptes) et la présence
   * du jour, plus des totaux globaux.
   */
  async getOverview() {
    const { dayStart, dayEnd } = this.todayRange();
    const [companies, attendance, unassignedShops] = await Promise.all([
      this.repository.findAllWithDetails(),
      this.repository.attendanceByShopForDay(dayStart, dayEnd),
      this.repository.countUnassignedShops(),
    ]);

    const byShop = this.buildAttendanceMap(attendance);

    const rows = companies.map((company) => {
      const shopIds = company.shops.map((s) => s.id);
      const day = shopIds.reduce<DayCounts>(
        (acc, shopId) => this.addCounts(acc, byShop.get(shopId)),
        { ...EMPTY_DAY },
      );

      return {
        id: company.id,
        name: company.name,
        code: company.code,
        contactEmail: company.contactEmail,
        phone: company.phone,
        status: company.status,
        createdAt: company.createdAt,
        shopsCount: company.shops.length,
        activeShopsCount: company.shops.filter((s) => s.status === "ACTIVE").length,
        workersCount: company.shops.reduce((sum, s) => sum + s._count.workers, 0),
        devicesCount: company.shops.reduce((sum, s) => sum + s._count.devices, 0),
        usersCount: company.users.length,
        ...day,
      };
    });

    const totals = rows.reduce(
      (acc, row) => ({
        companies: acc.companies + 1,
        activeCompanies:
          acc.activeCompanies + (row.status === "ACTIVE" ? 1 : 0),
        shops: acc.shops + row.shopsCount,
        workers: acc.workers + row.workersCount,
        devices: acc.devices + row.devicesCount,
        presentToday: acc.presentToday + row.presentToday,
        lateToday: acc.lateToday + row.lateToday,
        absentToday: acc.absentToday + row.absentToday,
      }),
      {
        companies: 0,
        activeCompanies: 0,
        shops: 0,
        workers: 0,
        devices: 0,
        presentToday: 0,
        lateToday: 0,
        absentToday: 0,
      },
    );

    return { totals, companies: rows, unassignedShops };
  }

  /** Détail d'une entreprise : ses shops, leurs compteurs, ses comptes. */
  async findOne(id: string) {
    const { dayStart, dayEnd } = this.todayRange();
    const [company, attendance] = await Promise.all([
      this.repository.findByIdWithDetails(id),
      this.repository.attendanceByShopForDay(dayStart, dayEnd),
    ]);
    if (!company) throw new NotFoundException("Entreprise introuvable.");

    const byShop = this.buildAttendanceMap(attendance);

    return {
      id: company.id,
      name: company.name,
      code: company.code,
      contactEmail: company.contactEmail,
      phone: company.phone,
      status: company.status,
      createdAt: company.createdAt,
      users: company.users,
      shops: company.shops
        .map((shop) => ({
          id: shop.id,
          name: shop.name,
          code: shop.code,
          city: shop.city,
          status: shop.status,
          workersCount: shop._count.workers,
          devicesCount: shop._count.devices,
          ...this.addCounts({ ...EMPTY_DAY }, byShop.get(shop.id)),
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  }

  async create(dto: CreateCompanyDto, actorUserId?: string) {
    const existing = await this.repository.findByCode(dto.code);
    if (existing) {
      throw new ConflictException("Une entreprise avec ce code existe déjà.");
    }
    const company = await this.repository.create(dto);
    await this.auditService.log({
      userId: actorUserId,
      action: "COMPANY_CREATED",
      entity: "Company",
      entityId: company.id,
      metadata: { name: company.name, code: company.code },
    });
    return company;
  }

  async update(id: string, dto: UpdateCompanyDto, actorUserId?: string) {
    const company = await this.repository.findById(id);
    if (!company) throw new NotFoundException("Entreprise introuvable.");

    if (dto.code && dto.code !== company.code) {
      const existing = await this.repository.findByCode(dto.code);
      if (existing) {
        throw new ConflictException("Une entreprise avec ce code existe déjà.");
      }
    }

    const updated = await this.repository.update(id, dto);
    await this.auditService.log({
      userId: actorUserId,
      action: "COMPANY_UPDATED",
      entity: "Company",
      entityId: id,
      metadata: { name: updated.name, code: updated.code, ...dto },
    });
    return updated;
  }

  private todayRange() {
    const now = new Date();
    const dayStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );
    const dayEnd = new Date(dayStart);
    dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);
    return { dayStart, dayEnd };
  }

  private buildAttendanceMap(
    rows: Array<{ shopId: string; status: string; _count: { _all: number } }>,
  ) {
    const map = new Map<string, DayCounts>();
    for (const row of rows) {
      const current = map.get(row.shopId) ?? { ...EMPTY_DAY };
      if (row.status === "ON_TIME") current.presentToday += row._count._all;
      if (row.status === "LATE") current.lateToday += row._count._all;
      if (row.status === "ABSENT") current.absentToday += row._count._all;
      map.set(row.shopId, current);
    }
    return map;
  }

  private addCounts(acc: DayCounts, counts?: DayCounts): DayCounts {
    if (!counts) return acc;
    return {
      presentToday: acc.presentToday + counts.presentToday,
      lateToday: acc.lateToday + counts.lateToday,
      absentToday: acc.absentToday + counts.absentToday,
    };
  }
}

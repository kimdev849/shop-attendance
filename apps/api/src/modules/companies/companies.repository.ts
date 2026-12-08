import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service";

/**
 * Repository responsible for all database operations related to Companies.
 * Service → Repository → Prisma → Database
 */
@Injectable()
export class CompaniesRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Sélection commune : défauts + shops + comptes rattachés. */
  private readonly detailInclude = {
    shops: {
      select: {
        id: true,
        name: true,
        code: true,
        city: true,
        status: true,
        _count: { select: { workers: true, devices: true } },
      },
    },
    users: {
      select: { id: true, email: true, role: true, isActive: true },
      orderBy: { email: "asc" },
    },
  } satisfies Prisma.CompanyInclude;

  async findAllWithDetails() {
    return this.prisma.company.findMany({
      include: this.detailInclude,
      orderBy: { name: "asc" },
    });
  }

  async findByIdWithDetails(id: string) {
    return this.prisma.company.findUnique({
      where: { id },
      include: this.detailInclude,
    });
  }

  async findByCode(code: string) {
    return this.prisma.company.findUnique({ where: { code } });
  }

  async findById(id: string) {
    return this.prisma.company.findUnique({ where: { id } });
  }

  async create(data: any) {
    return this.prisma.company.create({ data });
  }

  async update(id: string, data: any) {
    return this.prisma.company.update({ where: { id }, data });
  }

  /**
   * Pointages du jour agrégés par shop et par statut : une seule requête,
   * répartie ensuite par entreprise en mémoire.
   */
  async attendanceByShopForDay(dayStart: Date, dayEnd: Date) {
    return this.prisma.attendance.groupBy({
      by: ["shopId", "status"],
      where: { attendanceDate: { gte: dayStart, lt: dayEnd } },
      _count: { _all: true },
    });
  }

  async countUnassignedShops() {
    return this.prisma.shop.count({ where: { companyId: null } });
  }
}

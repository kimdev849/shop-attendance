import { Injectable, NotFoundException } from "@nestjs/common";
import { DayOfWeek } from "@prisma/client";
import { ScopeActor } from "../../common/tenant/tenant.service";
import { TenantService } from "../../common/tenant/tenant.service";
import { SchedulesRepository } from "./schedules.repository";
import { UpdateScheduleDto } from "./dto/update-schedule.dto";

@Injectable()
export class SchedulesService {
  constructor(
    private readonly repository: SchedulesRepository,
    private readonly tenant: TenantService,
  ) {}

  async findAll(params: { workerId?: string; shopId?: string; dayOfWeek?: DayOfWeek }, actor?: ScopeActor) {
    const scope = await this.tenant.shopFilter(actor, 'shopId');
    // Un shopId explicite hors périmètre ne doit rien renvoyer.
    const shopFilter = scope.shopId
      ? params.shopId
        ? { shopId: { in: (scope.shopId.in as string[]).filter((id) => id === params.shopId) } }
        : scope
      : { shopId: params.shopId };
    return this.repository.findMany({
      workerId: params.workerId,
      dayOfWeek: params.dayOfWeek,
      shopFilter,
    });
  }

  async findOne(id: string, actor?: ScopeActor) {
    const schedule = await this.repository.findById(id);
    if (!schedule) throw new NotFoundException("Horaire introuvable.");
    await this.tenant.assertShopAccess(actor, schedule.shopId);
    return schedule;
  }

  async findApplicableSchedule(workerId: string, date: Date) {
    const dayOfWeek = this.getDayOfWeek(date);
    return this.repository.findApplicable(workerId, dayOfWeek);
  }

  async upsert(workerId: string, shopId: string, dayOfWeek: DayOfWeek, dto: UpdateScheduleDto) {
    return this.repository.upsert({
      workerId,
      shopId,
      dayOfWeek,
      startTime: dto.startTime ?? "08:00",
      endTime: dto.endTime ?? "17:00",
      toleranceMinutes: dto.toleranceMinutes ?? 10,
    });
  }

  async update(id: string, dto: any, actor?: ScopeActor) {
    const existing = await this.findOne(id, actor) as any;
    // Update only the fields that are provided
    return this.repository.upsert({
      workerId: existing.workerId,
      shopId: existing.shopId,
      dayOfWeek: existing.dayOfWeek,
      startTime: dto.startTime ?? existing.startTime,
      endTime: dto.endTime ?? existing.endTime,
      toleranceMinutes: dto.toleranceMinutes ?? existing.toleranceMinutes,
    });
  }

  async remove(id: string, actor?: ScopeActor) {
    // Soft delete or actual delete depending on business rules
    await this.findOne(id, actor);
    return this.repository.delete(id);
  }

  private getDayOfWeek(date: Date): DayOfWeek {
    const days = [
      DayOfWeek.SUNDAY,
      DayOfWeek.MONDAY,
      DayOfWeek.TUESDAY,
      DayOfWeek.WEDNESDAY,
      DayOfWeek.THURSDAY,
      DayOfWeek.FRIDAY,
      DayOfWeek.SATURDAY,
    ];
    return days[date.getUTCDay()];
  }
}

import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { ScopeActor, TenantService } from "../../common/tenant/tenant.service";
import { DevicesRepository } from "./devices.repository";
import { CreateDeviceDto } from "./dto/create-device.dto";
import { UpdateDeviceDto } from "./dto/update-device.dto";

@Injectable()
export class DevicesService {
  private readonly logger = new Logger(DevicesService.name);

  constructor(
    private readonly repository: DevicesRepository,
    private readonly tenant: TenantService,
  ) {}

  async create(dto: CreateDeviceDto) {
    return this.repository.create(dto);
  }

  async findAll(
    params?: string | { search?: string; shopId?: string; status?: string; page?: number; limit?: number },
    actor?: ScopeActor,
  ) {
    try {
      // Auto-mark stale devices before listing
      await this.repository.markStaleDevicesOffline();

      if (typeof params === "string") {
        return this.repository.findMany({ where: { shopId: params } });
      }
      const { page = 1, limit = 20 } = params ?? {};
      // Cloisonnement : le shopId demandé ne peut pas sortir du périmètre.
      const scope = await this.tenant.shopFilter(actor, "shopId");
      const where: any = { ...scope };
      if (!scope.shopId && params?.shopId) where.shopId = params.shopId;
      if (params?.search) {
        where.OR = [
          { name: { contains: params.search, mode: "insensitive" } },
          { deviceIdentifier: { contains: params.search, mode: "insensitive" } },
        ];
      }
      if (params?.status) where.status = params.status;

      const [data, total] = await Promise.all([
        this.repository.findMany({ where, skip: (page - 1) * limit, take: limit }),
        this.repository.count(where),
      ]);

      // Compute isStale for each device (no heartbeat in 5 min)
      const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000);
      const enriched = data.map((d: any) => ({
        ...d,
        isStale: d.status === "ONLINE" && (!d.lastHeartbeatAt || d.lastHeartbeatAt < fiveMinAgo),
      }));

      return { data: enriched, total, page, limit, totalPages: Math.ceil(total / limit) };
    } catch (err: any) {
      this.logger.error(`findAll failed: ${err?.message}`);
      return { data: [], total: 0, page: params && typeof params !== "string" ? (params.page ?? 1) : 1, limit: params && typeof params !== "string" ? (params.limit ?? 20) : 20, totalPages: 0 };
    }
  }

  async findOne(id: string, actor?: ScopeActor) {
    const device = await this.repository.findById(id);
    if (!device) throw new NotFoundException("Tablette introuvable.");
    await this.tenant.assertShopAccess(actor, device.shopId);
    return device;
  }

  async update(id: string, dto: UpdateDeviceDto, actor?: ScopeActor) {
    await this.ensureExists(id, actor);
    if ((dto as any).shopId !== undefined) {
      await this.tenant.assertShopAccess(actor, (dto as any).shopId);
    }
    return this.repository.update(id, dto);
  }

  async touch(id: string) {
    return this.repository.touchLastSeen(id);
  }

  async heartbeat(id: string) {
    return this.repository.heartbeat(id);
  }

  /**
   * Find a device by name + shopId. Used by the tablet to link to an existing
   * device created by the admin on the dashboard.
   */
  async findByKey(name: string, shopId: string) {
    const device = await this.repository.findByNameAndShop(name, shopId);
    if (!device) throw new NotFoundException("Tablette introuvable. Créez-la d'abord depuis le dashboard admin.");
    return device;
  }

  private async ensureExists(id: string, actor?: ScopeActor) {
    const device = await this.repository.findById(id);
    if (!device) throw new NotFoundException("Tablette introuvable.");
    await this.tenant.assertShopAccess(actor, device.shopId);
    return device;
  }
}

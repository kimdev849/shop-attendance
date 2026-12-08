import { Global, Module } from "@nestjs/common";
import { TenantService } from "./tenant.service";

/**
 * Global : chaque module métier peut injecter TenantService sans import.
 */
@Global()
@Module({
  providers: [TenantService],
  exports: [TenantService],
})
export class TenantModule {}

import { Module } from "@nestjs/common";
import { CompaniesService } from "./companies.service";
import { CompaniesController } from "./companies.controller";
import { CompaniesRepository } from "./companies.repository";

@Module({
  providers: [CompaniesService, CompaniesRepository],
  controllers: [CompaniesController],
})
export class CompaniesModule {}

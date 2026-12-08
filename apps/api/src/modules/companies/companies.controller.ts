import { Body, Controller, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { UserRole } from "@prisma/client";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { RolesGuard } from "../../common/guards/roles.guard";
import { CompaniesService } from "./companies.service";
import { CreateCompanyDto } from "./dto/create-company.dto";
import { UpdateCompanyDto } from "./dto/update-company.dto";

/**
 * Vue multi-entreprises du SaaS : réservée au compte support (SUPER_ADMIN).
 * Les ADMIN d'une entreprise n'ont accès ni à la liste ni au détail.
 */
@ApiTags("companies")
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Roles(UserRole.SUPER_ADMIN)
@Controller({ path: "companies", version: "1" })
export class CompaniesController {
  constructor(private readonly companiesService: CompaniesService) {}

  @Get()
  getOverview() {
    return this.companiesService.getOverview();
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.companiesService.findOne(id);
  }

  @Post()
  create(@Body() dto: CreateCompanyDto, @CurrentUser("userId") userId: string) {
    return this.companiesService.create(dto, userId);
  }

  @Patch(":id")
  update(
    @Param("id") id: string,
    @Body() dto: UpdateCompanyDto,
    @CurrentUser("userId") userId: string,
  ) {
    return this.companiesService.update(id, dto, userId);
  }
}

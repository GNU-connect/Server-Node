import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminAuthModule } from 'src/api/admin/auth/admin-auth.module';
import { ScrapeRunsService } from 'src/api/admin/scrape-runs/application/scrape-runs.service';
import { ScrapeRun } from 'src/api/admin/scrape-runs/domain/entities/scrape-run.entity';
import { ScrapeRunRepository } from 'src/api/admin/scrape-runs/infrastructure/scrape-run.repository';
import { IScrapeRunRepository } from 'src/api/admin/scrape-runs/infrastructure/scrape-run.repository.interface';
import { ScrapeTargetsRepository } from 'src/api/admin/scrape-runs/infrastructure/scrape-targets.repository';
import { IScrapeTargetsRepository } from 'src/api/admin/scrape-runs/infrastructure/scrape-targets.repository.interface';
import { ScrapeRunsController } from 'src/api/admin/scrape-runs/presentation/scrape-runs.controller';
import { Cafeteria } from 'src/api/public/cafeterias/domain/entities/cafeteria.entity';
import { NoticeCategory } from 'src/api/public/notices/domain/entities/notice-category.entity';

@Module({
  imports: [TypeOrmModule.forFeature([ScrapeRun, Cafeteria, NoticeCategory]), AdminAuthModule],
  controllers: [ScrapeRunsController],
  providers: [
    ScrapeRunsService,
    { provide: IScrapeRunRepository, useClass: ScrapeRunRepository },
    { provide: IScrapeTargetsRepository, useClass: ScrapeTargetsRepository },
  ],
})
export class ScrapeRunsModule {}

import { Module } from '@nestjs/common';
import { BatchService } from './batch.service';
import { ConfigModule } from '@nestjs/config';
import { LoggerModule } from '@connectgnu/logger';
import { ScheduleModule } from '@nestjs/schedule';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DatabaseModule } from './database/database.module';
import { ShuttleTimetable } from './jobs/shuttle/shuttle-timetable.entity';
import { BATCH_JOBS, BatchJob } from './jobs/batch-job.interface';
import { AcademicCalendar } from './jobs/academic-calendar/academic-calendar.entity';
import { AcademicCalendarClient } from './jobs/academic-calendar/academic-calendar.client';
import { IAcademicCalendarClient } from './jobs/academic-calendar/academic-calendar.client.interface';
import { AcademicCalendarJob } from './jobs/academic-calendar/academic-calendar.job';
import { AcademicCalendarParser } from './jobs/academic-calendar/academic-calendar.parser';
import { AcademicCalendarRepository } from './jobs/academic-calendar/academic-calendar.repository';
import { IAcademicCalendarRepository } from './jobs/academic-calendar/academic-calendar.repository.interface';
import { Cafeteria } from './jobs/cafeteria/cafeteria.entity';
import { CafeteriaDiet } from './jobs/cafeteria/cafeteria-diet.entity';
import { CafeteriaClient } from './jobs/cafeteria/cafeteria.client';
import { ICafeteriaClient } from './jobs/cafeteria/cafeteria.client.interface';
import { CafeteriaJob } from './jobs/cafeteria/cafeteria.job';
import { CafeteriaParser } from './jobs/cafeteria/cafeteria.parser';
import { CafeteriaRepository } from './jobs/cafeteria/cafeteria.repository';
import { ICafeteriaRepository } from './jobs/cafeteria/cafeteria.repository.interface';
import { Notice } from './jobs/notice/notice.entity';
import { NoticeCategory } from './jobs/notice/notice-category.entity';
import { NoticeClient } from './jobs/notice/notice.client';
import { INoticeClient } from './jobs/notice/notice.client.interface';
import { NoticeParser } from './jobs/notice/notice.parser';
import { NoticeRepository } from './jobs/notice/notice.repository';
import { INoticeRepository } from './jobs/notice/notice.repository.interface';
import { UniversityNoticeJob } from './jobs/notice/university-notice.job';
import { FetchHttpClient } from './http/fetch-http.client';
import { IHttpClient } from './http/http-client.interface';
import { ShuttleClient } from './jobs/shuttle/shuttle.client';
import { IShuttleClient } from './jobs/shuttle/shuttle.client.interface';
import { ShuttleJob } from './jobs/shuttle/shuttle.job';
import { ShuttleParser } from './jobs/shuttle/shuttle.parser';
import { ShuttleRepository } from './jobs/shuttle/shuttle.repository';
import { IShuttleRepository } from './jobs/shuttle/shuttle.repository.interface';
import { ScrapeRun } from './scrape-run/scrape-run.entity';
import { ScrapeRunRepository } from './scrape-run/scrape-run.repository';
import { IScrapeRunRepository } from './scrape-run/scrape-run.repository.interface';
import { validate } from './config/env';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate }),
    LoggerModule.forRoot({ appName: 'connect-gnu-batch' }),
    ScheduleModule.forRoot(),
    DatabaseModule,
    TypeOrmModule.forFeature([
      ShuttleTimetable,
      ScrapeRun,
      AcademicCalendar,
      Cafeteria,
      CafeteriaDiet,
      Notice,
      NoticeCategory,
    ]),
  ],
  providers: [
    BatchService,
    { provide: IScrapeRunRepository, useClass: ScrapeRunRepository },
    { provide: IHttpClient, useClass: FetchHttpClient },
    { provide: IShuttleClient, useClass: ShuttleClient },
    ShuttleParser,
    { provide: IShuttleRepository, useClass: ShuttleRepository },
    ShuttleJob,
    { provide: ICafeteriaClient, useClass: CafeteriaClient },
    CafeteriaParser,
    { provide: ICafeteriaRepository, useClass: CafeteriaRepository },
    CafeteriaJob,
    { provide: INoticeClient, useClass: NoticeClient },
    NoticeParser,
    { provide: INoticeRepository, useClass: NoticeRepository },
    UniversityNoticeJob,
    { provide: IAcademicCalendarClient, useClass: AcademicCalendarClient },
    AcademicCalendarParser,
    { provide: IAcademicCalendarRepository, useClass: AcademicCalendarRepository },
    AcademicCalendarJob,
    {
      provide: BATCH_JOBS,
      useFactory: (...jobs: BatchJob[]): BatchJob[] => jobs,
      inject: [ShuttleJob, CafeteriaJob, UniversityNoticeJob, AcademicCalendarJob],
    },
  ],
})
export class BatchModule {}

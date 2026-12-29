import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AcademicCalendar } from './academic-calendar.entity';
import type { ParsedAcademicSchedule } from './parsed-academic-schedule';
import { IAcademicCalendarRepository } from './academic-calendar.repository.interface';

@Injectable()
export class AcademicCalendarRepository implements IAcademicCalendarRepository {
  constructor(private readonly dataSource: DataSource) {}

  /** 학사일정 전체를 교체한다. 삽입이 실패하면 삭제도 롤백된다. */
  async replaceAll(schedules: ParsedAcademicSchedule[]): Promise<void> {
    await this.dataSource.transaction(async manager => {
      await manager.query('DELETE FROM academic_calendar');
      await manager.insert(
        AcademicCalendar,
        schedules.map(({ calendarType, startDate, endDate, content }) => ({
          calendarType,
          startDate,
          endDate,
          content,
        })),
      );
    });
  }
}

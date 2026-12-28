import { AcademicCalendar } from 'src/api/public/schedules/domain/entities/academic-calendar.entity';

export abstract class IAcademicCalendarsRepository {
  /**
   * 특정 년월의 학사일정 조회 (종료되지 않은 일정만)
   * @param year 년도
   * @param month 월 (1-12)
   * @param calendarType 일정 타입 (1: 학부생, 2: 대학원생, 3: 교직원)
   */
  abstract findByYearAndMonth(
    year: number,
    month: number,
    calendarType?: number,
  ): Promise<AcademicCalendar[]>;
}

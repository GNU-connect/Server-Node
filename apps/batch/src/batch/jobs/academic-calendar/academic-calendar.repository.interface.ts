import type { ParsedAcademicSchedule } from './parsed-academic-schedule';

export abstract class IAcademicCalendarRepository {
  /** 학사일정 전체를 교체한다. 삽입이 실패하면 삭제도 롤백된다. */
  abstract replaceAll(schedules: ParsedAcademicSchedule[]): Promise<void>;
}

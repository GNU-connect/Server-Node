export abstract class IAcademicCalendarClient {
  /** 해당 연도의 학사일정 표 HTML을 가져온다. */
  abstract fetchYear(year: number): Promise<string>;
}

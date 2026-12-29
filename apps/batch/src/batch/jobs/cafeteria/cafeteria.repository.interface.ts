import type { Cafeteria } from './cafeteria.entity';
import type { ParsedCafeteriaDish } from './parsed-cafeteria-menu';

export abstract class ICafeteriaRepository {
  abstract findAll(): Promise<Cafeteria[]>;

  abstract findById(id: number): Promise<Cafeteria | null>;

  /**
   * 식당의 해당 기간 식단을 새 식단으로 교체하고 마지막 식단 날짜를 갱신한다.
   * 중간에 실패하면 삭제도 롤백된다.
   */
  abstract replaceWeek(
    cafeteriaId: number,
    range: { startDate: string; endDate: string },
    dishes: ParsedCafeteriaDish[],
  ): Promise<void>;
}

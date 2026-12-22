import { Notice } from 'src/api/public/notices/domain/entities/notice.entity';

export abstract class INoticesRepository {
  /**
   * 특정 카테고리의 최신 공지사항 조회
   * @param categoryId 카테고리 ID
   * @param limit 조회 개수
   */
  abstract findRecentByCategoryId(categoryId: number, limit: number): Promise<Notice[]>;

  /**
   * 여러 카테고리의 최신 공지사항을 한 번에 조회
   * @param categoryIds 카테고리 ID 배열
   * @param limit 각 카테고리당 조회 개수
   * @returns 카테고리 ID별 공지사항 목록
   */
  abstract findRecentByCategoryIds(
    categoryIds: number[],
    limit: number,
  ): Promise<Map<number, Notice[]>>;
}

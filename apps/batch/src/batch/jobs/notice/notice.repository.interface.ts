import type { NoticeCategory } from './notice-category.entity';
import type { ParsedNotice } from './parsed-notice';

export abstract class INoticeRepository {
  abstract findCategoriesByDepartmentId(departmentId: number): Promise<NoticeCategory[]>;

  abstract findCategoryById(id: number): Promise<NoticeCategory | null>;

  /**
   * 새 공지를 누적 저장하고 카테고리의 last_ntt_sn을 올린다.
   * (category_id, ntt_sn) 유니크 인덱스 덕분에 재실행해도 중복이 생기지 않는다.
   */
  abstract saveNew(categoryId: number, notices: ParsedNotice[]): Promise<void>;
}

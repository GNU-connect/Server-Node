import { NoticeCategory } from 'src/api/public/notices/domain/entities/notice-category.entity';

export abstract class INoticeCategoriesRepository {
  /**
   * 특정 학과/학교의 카테고리 목록 조회
   * @param departmentId 학과 ID (117: 학교 공지)
   */
  abstract findByDepartmentId(departmentId: number): Promise<NoticeCategory[]>;

  /**
   * 특정 카테고리명으로 학교 공지 카테고리 조회
   * @param departmentId 학과 ID
   * @param categoryName 카테고리명
   */
  abstract findByDepartmentIdAndCategory(
    departmentId: number,
    categoryName: string,
  ): Promise<NoticeCategory | null>;

  /**
   * 특정 학과/학교의 특정 카테고리명들 조회
   * @param departmentId 학과 ID
   * @param categoryNames 카테고리명 배열
   */
  abstract findByDepartmentIdAndCategories(
    departmentId: number,
    categoryNames: string[],
  ): Promise<NoticeCategory[]>;

  /**
   * 여러 학과의 모든 카테고리 조회
   * @param departmentIds 학과 ID 배열
   * @returns 카테고리 목록 (department relation 포함)
   */
  abstract findByDepartmentIds(departmentIds: number[]): Promise<NoticeCategory[]>;
}

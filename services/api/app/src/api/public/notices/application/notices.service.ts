import { Injectable } from '@nestjs/common';
import {
  NoticeCategoryResult,
  NoticeListResult,
} from 'src/api/public/notices/application/dtos/results/notice-list-result.dto';
import { INoticeCategoriesRepository } from 'src/api/public/notices/infrastructure/notice-categories.repository.interface';
import { NoticeCategory } from 'src/api/public/notices/domain/entities/notice-category.entity';
import { Notice } from 'src/api/public/notices/domain/entities/notice.entity';
import { INoticesRepository } from 'src/api/public/notices/infrastructure/notices.repository.interface';
import { DepartmentDetailResult } from 'src/api/public/departments/application/dtos/results/department-detail-result.dto';

@Injectable()
export class NoticesService {
  private readonly UNIVERSITY_DEPARTMENT_ID = 117;

  private readonly TARGET_CATEGORIES = ['기관', '채용', '장학', '외부기관 행사', '학사'];

  private readonly DEFAULT_LIMIT_PER_CATEGORY = 10;

  constructor(
    private readonly noticesRepository: INoticesRepository,
    private readonly noticeCategoriesRepository: INoticeCategoriesRepository,
  ) {}

  /**
   * 학교 공지사항 조회
   * @returns 카테고리별 공지사항 Map (데이터가 없으면 빈 Map)
   */
  async getUniversityNotices(options?: { limitPerCategory?: number }): Promise<NoticeListResult> {
    const limitPerCategory = options?.limitPerCategory ?? this.DEFAULT_LIMIT_PER_CATEGORY;
    const categories = await this.noticeCategoriesRepository.findByDepartmentIdAndCategories(
      this.UNIVERSITY_DEPARTMENT_ID,
      this.TARGET_CATEGORIES,
    );

    if (categories.length === 0) {
      return { categories: [] };
    }

    const categoryIds = categories.map(category => category.id);
    const noticesByCategory = await this.noticesRepository.findRecentByCategoryIds(
      categoryIds,
      limitPerCategory,
    );

    const categoriesResult: NoticeCategoryResult[] = [];

    for (const targetCategory of this.TARGET_CATEGORIES) {
      const category = categories.find(c => c.category === targetCategory);
      if (category) {
        const notices = noticesByCategory.get(category.id) || [];
        if (notices.length > 0) {
          categoriesResult.push(this.createNoticeCategoryResult(category, notices));
        }
      }
    }

    return { categories: categoriesResult };
  }

  /**
   * 학과 공지사항 조회
   * @param department 사용자의 학과 (id, parentDepartmentId 사용)
   * @returns 카테고리별 공지사항 Map
   */
  async getDepartmentNotices(
    department: Pick<DepartmentDetailResult, 'id' | 'parentDepartmentId'>,
    options?: { limitPerCategory?: number },
  ): Promise<NoticeListResult> {
    const limitPerCategory = options?.limitPerCategory ?? this.DEFAULT_LIMIT_PER_CATEGORY;

    const departmentIds: number[] = [department.id];
    if (department.parentDepartmentId) {
      departmentIds.push(department.parentDepartmentId);
    }

    const categories = await this.noticeCategoriesRepository.findByDepartmentIds(departmentIds);

    if (categories.length === 0) {
      return { categories: [] };
    }

    const categoryIds = categories.map(category => category.id);
    const noticesByCategory = await this.noticesRepository.findRecentByCategoryIds(
      categoryIds,
      limitPerCategory,
    );

    const categoriesResult: NoticeCategoryResult[] = [];

    for (const category of categories) {
      const notices = noticesByCategory.get(category.id) || [];
      if (notices.length > 0) {
        categoriesResult.push(this.createNoticeCategoryResult(category, notices));
      }
    }

    return { categories: categoriesResult };
  }

  private createNoticeCategoryResult(
    category: NoticeCategory,
    notices: Notice[],
  ): NoticeCategoryResult {
    return {
      category: category.category,
      mi: category.mi,
      bbsId: category.bbsId,
      departmentName: category.department?.name,
      departmentEn: category.department?.departmentEn,
      notices: notices.map(notice => ({
        title: notice.title,
        nttSn: notice.nttSn,
        createdAt: notice.createdAt,
      })),
    };
  }
}

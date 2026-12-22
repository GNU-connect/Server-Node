import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { NoticeCategory } from 'src/api/public/notices/domain/entities/notice-category.entity';
import { In, Repository } from 'typeorm';
import { INoticeCategoriesRepository } from 'src/api/public/notices/infrastructure/notice-categories.repository.interface';

@Injectable()
export class NoticeCategoriesRepository implements INoticeCategoriesRepository {
  constructor(
    @InjectRepository(NoticeCategory)
    private readonly noticeCategoryRepository: Repository<NoticeCategory>,
  ) {}

  /**
   * 특정 학과/학교의 카테고리 목록 조회
   * @param departmentId 학과 ID (117: 학교 공지)
   * @returns 카테고리 목록
   */
  findByDepartmentId(departmentId: number): Promise<NoticeCategory[]> {
    return this.noticeCategoryRepository.find({
      where: {
        departmentId,
      },
      order: {
        category: 'ASC',
      },
    });
  }

  /**
   * 특정 카테고리명으로 학교 공지 카테고리 조회
   * @param departmentId 학과 ID
   * @param categoryName 카테고리명
   * @returns 카테고리 정보
   */
  findByDepartmentIdAndCategory(
    departmentId: number,
    categoryName: string,
  ): Promise<NoticeCategory | null> {
    return this.noticeCategoryRepository.findOneBy({
      departmentId,
      category: categoryName,
    });
  }

  /**
   * 특정 학과/학교의 특정 카테고리명들 조회
   * @param departmentId 학과 ID
   * @param categoryNames 카테고리명 배열
   * @returns 카테고리 목록
   */
  findByDepartmentIdAndCategories(
    departmentId: number,
    categoryNames: string[],
  ): Promise<NoticeCategory[]> {
    return this.noticeCategoryRepository.find({
      where: {
        departmentId,
        category: In(categoryNames),
      },
    });
  }

  /**
   * 여러 학과의 모든 카테고리 조회
   * @param departmentIds 학과 ID 배열
   * @returns 카테고리 목록 (department relation 포함)
   */
  findByDepartmentIds(departmentIds: number[]): Promise<NoticeCategory[]> {
    return this.noticeCategoryRepository
      .createQueryBuilder('category')
      .leftJoinAndSelect('category.department', 'department')
      .where('category.department_id IN (:...departmentIds)', { departmentIds })
      .orderBy('category.department_id', 'ASC')
      .addOrderBy('category.category', 'ASC')
      .getMany();
  }
}

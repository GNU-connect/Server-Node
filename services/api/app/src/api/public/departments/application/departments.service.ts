import { Cache, CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { DepartmentDetailResult } from 'src/api/public/departments/application/dtos/results/department-detail-result.dto';
import { DepartmentListResult } from 'src/api/public/departments/application/dtos/results/department-list-result.dto';
import { IDepartmentsRepository } from 'src/api/public/departments/infrastructure/departments.repository.interface';
import { CacheKey } from 'src/api/common/decorators/cache-key.decorator';

@Injectable()
export class DepartmentsService {
  readonly logger = new Logger(DepartmentsService.name);

  constructor(
    private readonly departmentsRepository: IDepartmentsRepository,
    @Inject(CACHE_MANAGER) readonly cacheManager: Cache,
  ) {}

  @CacheKey({
    key: ([collegeId, page, pageSize]) => {
      return `departments:college:${collegeId}:page:${Math.max(
        page as number,
        1,
      )}:size:${pageSize}`;
    },
  })
  public async findAll(
    collegeId: number,
    page: number,
    pageSize: number,
  ): Promise<DepartmentListResult> {
    const safePage = Math.max(page, 1);

    const [departments, total] = await this.departmentsRepository.findByCollegeId(
      collegeId,
      safePage,
      pageSize,
    );

    return {
      departments: departments.map(department => ({
        id: department.id,
        name: department.name,
      })),
      total,
    };
  }

  @CacheKey({
    key: ([departmentId]) => `department:${departmentId as number}`,
  })
  public async findById(departmentId: number): Promise<DepartmentDetailResult | null> {
    const department = await this.departmentsRepository.findById(departmentId);
    if (!department) {
      return null;
    }
    return {
      id: department.id,
      name: department.name,
      collegeId: department.collegeId,
      parentDepartmentId: department.parentDepartmentId ?? null,
    };
  }
}

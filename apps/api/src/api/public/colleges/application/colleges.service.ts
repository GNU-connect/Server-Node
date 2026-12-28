import { Cache, CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  CollegeItemResult,
  CollegeListResult,
} from 'src/api/public/colleges/application/dtos/results/college-list-result.dto';
import { ICollegesRepository } from 'src/api/public/colleges/infrastructure/colleges.repository.interface';
import { CacheKey } from 'src/api/common/decorators/cache-key.decorator';

@Injectable()
export class CollegesService {
  readonly logger = new Logger(CollegesService.name);

  constructor(
    private readonly collegesRepository: ICollegesRepository,
    @Inject(CACHE_MANAGER) readonly cacheManager: Cache,
  ) {}

  @CacheKey({
    key: ([page, pageSize]) =>
      `colleges:page:${Math.max(page as number, 1)}:size:${pageSize as number}`,
  })
  public async findAll(page: number, pageSize: number): Promise<CollegeListResult> {
    const safePage = Math.max(page, 1);
    const [colleges, total] = await this.collegesRepository.findAll(safePage, pageSize);
    return {
      colleges: colleges.map(college => ({
        id: college.id,
        name: college.name,
        thumbnailUrl: college.thumbnailUrl,
      })),
      total,
    };
  }

  @CacheKey({
    key: ([collegeId]) => `college:${collegeId as number}`,
  })
  public async findById(collegeId: number): Promise<CollegeItemResult | null> {
    const college = await this.collegesRepository.findById(collegeId);
    if (!college) {
      return null;
    }
    return {
      id: college.id,
      name: college.name,
      thumbnailUrl: college.thumbnailUrl,
    };
  }
}

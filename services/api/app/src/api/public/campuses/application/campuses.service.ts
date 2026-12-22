import { Cache, CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  CampusItemResult,
  CampusListResult,
} from 'src/api/public/campuses/application/dtos/results/campus-list-result.dto';
import { ICampusesRepository } from 'src/api/public/campuses/infrastructure/campuses.repository.interface';
import { CacheKey } from 'src/api/common/decorators/cache-key.decorator';

@Injectable()
export class CampusesService {
  readonly logger = new Logger(CampusesService.name);

  private readonly SERVICE_CAMPUS_IDS = [1, 2, 3, 4];

  constructor(
    private readonly campusesRepository: ICampusesRepository,
    @Inject(CACHE_MANAGER) readonly cacheManager: Cache,
  ) {}

  @CacheKey({
    key: () => 'campuses',
  })
  public async findAll(): Promise<CampusListResult> {
    const campuses = await this.campusesRepository.findAllByIdIn(this.SERVICE_CAMPUS_IDS);
    return {
      campuses: campuses.map(campus => ({
        id: campus.id,
        name: campus.name,
        thumbnailUrl: campus.thumbnailUrl,
      })),
    };
  }

  @CacheKey({
    key: ([campusId]) => `campus:${campusId as number}`,
  })
  public async findById(campusId: number): Promise<CampusItemResult | null> {
    const campus = await this.campusesRepository.findById(campusId);
    if (!campus) {
      return null;
    }
    return {
      id: campus.id,
      name: campus.name,
      thumbnailUrl: campus.thumbnailUrl,
    };
  }
}

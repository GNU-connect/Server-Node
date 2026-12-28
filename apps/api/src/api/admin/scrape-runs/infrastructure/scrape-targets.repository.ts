import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ScrapeRunType } from 'src/api/admin/scrape-runs/domain/entities/scrape-run.entity';
import { Cafeteria } from 'src/api/public/cafeterias/domain/entities/cafeteria.entity';
import { NoticeCategory } from 'src/api/public/notices/domain/entities/notice-category.entity';
import { Repository } from 'typeorm';
import {
  IScrapeTargetsRepository,
  ScrapeTarget,
} from 'src/api/admin/scrape-runs/infrastructure/scrape-targets.repository.interface';

const UNIVERSITY_DEPARTMENT_ID = 117;

@Injectable()
export class ScrapeTargetsRepository implements IScrapeTargetsRepository {
  constructor(
    @InjectRepository(Cafeteria)
    private readonly cafeteriaRepository: Repository<Cafeteria>,
    @InjectRepository(NoticeCategory)
    private readonly noticeCategoryRepository: Repository<NoticeCategory>,
  ) {}

  /** 수집 대상 목록. 대상 없이 도는 타입이면 null을 반환한다. */
  async findByType(type: ScrapeRunType): Promise<ScrapeTarget[] | null> {
    switch (type) {
      case 'cafeteria':
        return this.findCafeteriaTargets();
      case 'university-notice':
        return this.findUniversityNoticeTargets();
      default:
        return null;
    }
  }

  private async findCafeteriaTargets(): Promise<ScrapeTarget[]> {
    const cafeterias = await this.cafeteriaRepository.find({
      relations: { campus: true },
      order: { id: 'ASC' },
    });
    return cafeterias.map(cafeteria => ({
      id: String(cafeteria.id),
      meta: [
        { label: '캠퍼스', value: cafeteria.campus.name },
        { label: '식당', value: cafeteria.name },
      ],
    }));
  }

  private async findUniversityNoticeTargets(): Promise<ScrapeTarget[]> {
    const categories = await this.noticeCategoryRepository.find({
      where: { departmentId: UNIVERSITY_DEPARTMENT_ID },
      order: { id: 'ASC' },
    });
    return categories.map(category => ({
      id: String(category.id),
      meta: [{ label: '게시판', value: category.category }],
    }));
  }
}

import {
  ScrapeRun,
  ScrapeRunStatus,
  ScrapeRunType,
} from 'src/api/admin/scrape-runs/domain/entities/scrape-run.entity';

export interface ScrapeRunSearchCondition {
  type?: ScrapeRunType;
  target?: string;
  status?: ScrapeRunStatus;
  cursor?: number;
  limit: number;
}

export abstract class IScrapeRunRepository {
  abstract findMany(condition: ScrapeRunSearchCondition): Promise<ScrapeRun[]>;

  abstract findById(id: number): Promise<ScrapeRun | null>;

  /** 타입별 가장 최근 run */
  abstract findLatestPerType(): Promise<ScrapeRun[]>;

  /** 타입별 가장 최근 성공 run */
  abstract findLastSucceededPerType(): Promise<ScrapeRun[]>;

  /** (타입, 대상)별 가장 최근 run. 대상 없는 run은 제외한다. */
  abstract findLatestPerTarget(): Promise<ScrapeRun[]>;

  /** (타입, 대상)별 가장 최근 성공 run. 대상 없는 run은 제외한다. */
  abstract findLastSucceededPerTarget(): Promise<ScrapeRun[]>;

  /**
   * 수동 실행 요청을 대기 상태로 등록한다.
   * 같은 (타입, 대상)의 run이 이미 대기/실행 중이면 null을 반환한다.
   */
  abstract createPending(type: ScrapeRunType, target?: string | null): Promise<ScrapeRun | null>;
}

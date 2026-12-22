import { ScrapeRunType } from 'src/api/admin/scrape-runs/domain/entities/scrape-run.entity';

/** 대상을 설명하는 항목 하나. 화면에 라벨과 함께 표시된다. */
export interface ScrapeTargetMeta {
  label: string;
  value: string;
}

export interface ScrapeTarget {
  id: string;
  /** 일반 → 구체 순서 (예: [캠퍼스, 식당]). 마지막 항목이 대상을 가장 구체적으로 가리킨다. */
  meta: ScrapeTargetMeta[];
}

/** 대상의 대표 이름. 메타데이터의 마지막(가장 구체적인) 값이다. */
export function targetNameOf(meta: ScrapeTargetMeta[]): string | null {
  return meta.length === 0 ? null : meta[meta.length - 1].value;
}

export abstract class IScrapeTargetsRepository {
  /** 수집 대상 목록. 대상 없이 도는 타입이면 null을 반환한다. */
  abstract findByType(type: ScrapeRunType): Promise<ScrapeTarget[] | null>;
}

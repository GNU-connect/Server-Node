import type { ScrapeRunTrigger } from './scrape-run.entity';

export interface ClaimedScrapeRun {
  id: number;
  type: string;
  target: string | null;
}

export abstract class IScrapeRunRepository {
  /**
   * 바로 실행 상태의 run을 만든다.
   * 같은 (타입, 대상)의 run이 이미 대기/실행 중이면 null을 반환한다.
   */
  abstract start(
    type: string,
    trigger: ScrapeRunTrigger,
    target?: string | null,
  ): Promise<number | null>;

  /** 가장 오래된 대기 중 run 하나를 실행 상태로 바꾸고 반환한다. */
  abstract claimPending(): Promise<ClaimedScrapeRun | null>;

  abstract succeed(id: number): Promise<void>;

  abstract fail(id: number, errorMessage: string): Promise<void>;

  /** 프로세스 종료로 실행 중 상태에 남은 run을 실패 처리한다. */
  abstract failInterrupted(): Promise<number>;
}

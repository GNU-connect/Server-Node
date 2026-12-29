import { Cache, CACHE_MANAGER, CacheModule } from '@nestjs/cache-manager';
import { Inject, Injectable } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { CacheKey } from 'src/api/common/decorators/cache-key.decorator';

@Injectable()
class SampleService {
  calls = 0;

  constructor(@Inject(CACHE_MANAGER) readonly cacheManager: Cache) {}

  @CacheKey({ key: ([id]) => `sample:${id as number}` })
  async byId(id: number) {
    this.calls += 1;
    return { id, at: new Date('2026-01-01T00:00:00Z'), tags: ['a', 'b'] };
  }

  @CacheKey({ key: ([id]) => `short:${id as number}`, ttl: 50 })
  async short(id: number) {
    this.calls += 1;
    return { id };
  }

  @CacheKey({ key: () => 'nullish' })
  async nullish() {
    this.calls += 1;
    return null;
  }
}

describe('CacheKey 데코레이터 (실제 CacheModule 사용)', () => {
  let service: SampleService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [CacheModule.register({ ttl: 60 * 60 * 1000 })],
      providers: [SampleService],
    }).compile();
    service = moduleRef.get(SampleService);
  });

  it('첫 호출은 원본을 실행하고 같은 키의 두 번째 호출은 캐시에서 준다', async () => {
    const first = await service.byId(1);
    const second = await service.byId(1);

    expect(service.calls).toBe(1);
    expect(second).toEqual(first);
  });

  it('키가 다르면 각각 원본을 실행한다', async () => {
    await service.byId(1);
    await service.byId(2);

    expect(service.calls).toBe(2);
  });

  it('객체 안의 Date와 배열이 캐시를 거쳐도 그대로다', async () => {
    await service.byId(1);
    const cached = await service.byId(1);

    expect(service.calls).toBe(1); // 두 번째는 반드시 캐시에서 온 값이어야 한다
    expect(cached.at).toBeInstanceOf(Date);
    expect(cached.at.toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(cached.tags).toEqual(['a', 'b']);
  });

  it('데코레이터에 지정한 ttl(ms)이 지나면 다시 원본을 실행한다', async () => {
    await service.short(1);
    await service.short(1);
    expect(service.calls).toBe(1);

    await new Promise(resolve => setTimeout(resolve, 120));
    await service.short(1);

    expect(service.calls).toBe(2);
  });

  it('모듈 기본 ttl(1시간, ms)이 적용되어 만료 시각이 약 1시간 뒤다', async () => {
    await service.byId(1);

    const expiresAt = await service.cacheManager.ttl('sample:1');
    const remainingMs = (expiresAt as number) - Date.now();

    expect(remainingMs).toBeGreaterThan(60 * 60 * 1000 - 5000);
    expect(remainingMs).toBeLessThanOrEqual(60 * 60 * 1000);
  });

  it('null 결과는 캐시된 값으로 취급하지 않아 매번 원본을 실행한다', async () => {
    await service.nullish();
    await service.nullish();

    expect(service.calls).toBe(2);
  });

  it('cacheManager.get은 없는 키에 null 또는 undefined를 돌려준다', async () => {
    const value = await service.cacheManager.get('missing-key');

    expect(value === null || value === undefined).toBe(true);
  });
});

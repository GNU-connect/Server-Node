# Nest 11 및 jest 버전 통일 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** api를 Nest 9에서 11로 올리고 jest 30, TypeScript 5.9 등 두 앱의 공통 의존성을 하나로 통일한 뒤, pnpm catalog로 버전을 한 곳에서 관리한다.

**Architecture:** 한 브랜치(`chore/nest-11-unification`)에서 커밋을 단계별로 나눈다. 업그레이드 전에 캐시와 Express 동작을 고정하는 특성 테스트를 먼저 넣어, 업그레이드 후 같은 테스트가 통과하는지로 동작 보존을 증명한다. 매 단계 끝에서 api, batch 테스트를 실행한다.

**Tech Stack:** pnpm 9.9.0 workspace, NestJS 11, jest 30, ts-jest 29.4, TypeScript 5.9, cache-manager 7, Express 5, Docker(node:24.22.1-slim)

**Spec:** `docs/superpowers/specs/2026-12-28-nest-11-unification-design.md`

## Global Constraints

- 브랜치: `chore/nest-11-unification` (dev 기준). push와 PR 생성은 계획 범위 밖이며 마지막에 사용자에게 확인한다.
- 목표 버전: Nest 11.1.x, `@nestjs/swagger` 11, `@nestjs/config` 4, `@nestjs/typeorm` 11, `@nestjs/cache-manager` 3, `cache-manager` 7, jest 30, ts-jest 29.4, `@types/jest` 30, `@types/express` 5, TypeScript 5.9, `@types/node` 22, `reflect-metadata` 0.2
- 변경 금지: api의 `typeorm`(0.3.x 유지), `nest-winston`, `@sentry/*`, eslint 8, prettier 2, `@typescript-eslint` 7
- `.github/` 아래 파일(워크플로)은 수정하지 않는다. 필요해지면 중단하고 사용자에게 알린다.
- 기준선: api 테스트 157개, batch 87개. 새로 추가하는 특성 테스트만큼만 늘어야 한다.
- DB 스키마와 `supabase/`는 건드리지 않는다. `synchronize: false` 유지.
- 사용자 로컬 파일(`infra/.env.local`, 루트 `.env`)은 읽거나 수정하지 않는다.
- 임시 산출물은 `SCRATCH=/private/tmp/claude-501/s/654656308385/scratchpad/nest11`에 둔다. 저장소에 커밋하지 않는다.
- 커밋 메시지 끝에 `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`를 붙인다.
- 커밋 메시지는 기존 이모지 규칙을 따른다 (📝 docs, ♻️ refactor, ⬆️ deps, ✅ test, 🔧 chore, 🐳 docker).

## Review Focus

스펙이 암시하지만 기존 테스트가 잡지 못하는 위험이다. 각 항목의 테스트는 해당 Task에 포함돼 있다.

1. **캐시 get/set 의미**: 미스 시 `undefined`/`null` 처리, ttl 만료, 객체와 `Date` 값 왕복이 달라지면 식단·식당 API가 잘못된 데이터를 준다. → Task 2
2. **Express 5 쿼리 파싱**: 스칼라 쿼리(`?campusId=1`)가 `ValidationPipe`의 transform을 거쳐 숫자로 들어오는지. → Task 2
3. **쿠키 발급·삭제 속성**: 어드민 로그인 쿠키의 `HttpOnly`, `SameSite`, `Path`, `Max-Age`와 로그아웃 시 삭제. 기존 `admin-auth.controller.spec.ts`가 검증하므로 업그레이드 후 통과 여부로 확인한다. → Task 5, 6
4. **OpenAPI 출력 변경**: swagger 7→11에서 스키마나 경로가 의도치 않게 바뀌는지. → Task 1, 6
5. **운영 이미지**: Node 24 이미지에서 argon2 네이티브 모듈 로드와 `pnpm deploy`가 새 lockfile, catalog에서 동작하는지. → Task 7, 8

---

### Task 1: 기준선 수집 (저장소 변경 없음)

**Files:**
- Create (scratch only): `$SCRATCH/smoke.sh`, `$SCRATCH/baseline/*`
- 저장소 파일은 수정하지 않는다.

**Interfaces:**
- Produces: `$SCRATCH/baseline/{api,batch}-{lint,knip,test,build}.log`, `$SCRATCH/baseline/openapi.before.json`, `$SCRATCH/baseline/health.before.json`, `$SCRATCH/baseline/image-{api,batch}.before.txt`, `$SCRATCH/smoke.sh <label>` (이후 Task에서 재사용)

- [ ] **Step 1: 작업 환경 확인**

Run: `cd /Users/dongho/Desktop/Github/Server-Node && git branch --show-current && git status --porcelain | head -3 && docker info --format '{{.ServerVersion}}'`
Expected: `chore/nest-11-unification`, 변경 없음, Docker 버전 출력. Docker가 꺼져 있으면 사용자에게 켜 달라고 요청하고 중단한다.

- [ ] **Step 2: 의존성 설치와 기준 테스트 수 확인**

Run:
```bash
mkdir -p /private/tmp/claude-501/s/654656308385/scratchpad/nest11/baseline
cd /Users/dongho/Desktop/Github/Server-Node && pnpm install --frozen-lockfile --config.confirmModulesPurge=false
for app in api batch; do
  for t in lint:check knip test build; do
    pnpm --filter @connectgnu/$app $t > /private/tmp/claude-501/s/654656308385/scratchpad/nest11/baseline/$app-${t//:/_}.log 2>&1; echo "$app $t exit=$?"
  done
done
grep -E "^Tests:" /private/tmp/claude-501/s/654656308385/scratchpad/nest11/baseline/{api,batch}-test.log
```
Expected: 8개 모두 `exit=0`, `Tests: 157 passed, 157 total` (api), `Tests: 87 passed, 87 total` (batch). 숫자가 다르면 그 숫자를 기준선으로 삼고 ledger에 적는다. `lint:check`가 실패하면 dev 기준 기존 문제이므로 로그를 남기고 사용자에게 알린다.

- [ ] **Step 3: 스모크 스크립트 작성**

`$SCRATCH/smoke.sh`를 아래 내용으로 만들고 실행 권한을 준다.
```bash
#!/bin/bash
# 사용법: smoke.sh <label>  (api를 빌드해 임시 postgres에 붙여 기동하고 health와 OpenAPI를 저장)
set -euo pipefail
LABEL=$1
OUT=/private/tmp/claude-501/s/654656308385/scratchpad/nest11/baseline
cd /Users/dongho/Desktop/Github/Server-Node
pnpm --filter @connectgnu/api build > "$OUT/smoke-build-$LABEL.log" 2>&1
docker start nest11-pg >/dev/null 2>&1 || docker run -d --name nest11-pg \
  -e POSTGRES_PASSWORD=pw -e POSTGRES_DB=app -p 54399:5432 postgres:16-alpine >/dev/null
for i in $(seq 1 30); do docker exec nest11-pg pg_isready -U postgres >/dev/null 2>&1 && break; sleep 1; done
cd apps/api
PORT=13111 DB_HOST=127.0.0.1 DB_PORT=54399 DB_USERNAME=postgres DB_PASSWORD=pw DB_DATABASE=app \
  NODE_ENV=development node dist/main > "$OUT/api-run-$LABEL.log" 2>&1 &
PID=$!
trap 'kill $PID 2>/dev/null || true' EXIT
for i in $(seq 1 40); do
  curl -sf localhost:13111/api/health -o "$OUT/health.$LABEL.json" && break; sleep 1
done
cat "$OUT/health.$LABEL.json"; echo
curl -sf localhost:13111/api/api-docs-json | python3 -m json.tool --sort-keys > "$OUT/openapi.$LABEL.json"
wc -l "$OUT/openapi.$LABEL.json"
```

- [ ] **Step 4: 기준선 스모크 실행**

Run: `chmod +x /private/tmp/claude-501/s/654656308385/scratchpad/nest11/smoke.sh && /private/tmp/claude-501/s/654656308385/scratchpad/nest11/smoke.sh before`
Expected: `{"status":"ok","database":"up"}`와 OpenAPI 줄 수(0보다 큼). OpenAPI 경로가 404면 `main.ts`의 `SwaggerModule.setup('api/api-docs', ...)`를 보고 JSON 주소(`/api/api-docs-json` 또는 `/api/api-docs/json`)를 찾아 스크립트를 고친 뒤 다시 실행한다.

- [ ] **Step 5: 기준선 Docker 이미지 파일 목록**

Run:
```bash
cd /Users/dongho/Desktop/Github/Server-Node
B=/private/tmp/claude-501/s/654656308385/scratchpad/nest11/baseline
for app in api batch; do
  docker build -q -f apps/$app/Dockerfile --target prod -t nest11-$app:before . > /dev/null
  docker run --rm --entrypoint sh nest11-$app:before -c 'ls /app/dist | head -50; ls /app/node_modules | wc -l' > $B/image-$app.before.txt
  docker image inspect nest11-$app:before --format '{{.Size}}' >> $B/image-$app.before.txt
done
cat $B/image-api.before.txt | tail -3
```
Expected: 빌드 성공, 파일 목록 저장됨. Dockerfile의 런타임 경로(`/app/...`)가 다르면 `docker run --rm --entrypoint sh <image> -c 'pwd; ls'`로 확인해 맞춘다.

- [ ] **Step 6: 완료 확인 (커밋 없음)**

Run: `git -C /Users/dongho/Desktop/Github/Server-Node status --porcelain | head -3`
Expected: 출력 없음(저장소 변경 없음).

---

### Task 2: 캐시와 Express 동작 특성 테스트 추가 (업그레이드 전)

업그레이드 전 버전에서 현재 동작을 고정한다. 이 테스트는 **지금 통과해야 하고**, Task 5 이후에도 통과해야 한다. 일반 TDD와 달리 처음부터 통과하는 것이 정상이며, 가치는 업그레이드 후 실패 여부에 있다. 따라서 Step 2의 "의도적으로 깨뜨려 보기"로 테스트가 실제로 잡아내는지 확인한다.

**Files:**
- Create: `apps/api/src/api/common/decorators/cache-key.decorator.spec.ts`
- Create: `apps/api/src/api/common/express-compat.spec.ts`

**Interfaces:**
- Consumes: `CacheKey` from `src/api/common/decorators/cache-key.decorator` (기존), `CACHE_MANAGER`, `CacheModule`, `Cache` from `@nestjs/cache-manager`
- Produces: 두 spec 파일 (Task 5, 6의 회귀 신호)

- [ ] **Step 1: 캐시 특성 테스트 작성**

`apps/api/src/api/common/decorators/cache-key.decorator.spec.ts`:
```ts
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
```

- [ ] **Step 2: 쿼리 파싱 특성 테스트 작성**

`apps/api/src/api/common/express-compat.spec.ts`:
```ts
import { Controller, Get, INestApplication, Query, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Type } from 'class-transformer';
import { IsInt, IsOptional } from 'class-validator';
import * as request from 'supertest';

class SampleQueryDto {
  @Type(() => Number)
  @IsInt()
  campusId: number;

  @IsOptional()
  keyword?: string;
}

@Controller('compat')
class CompatController {
  @Get('query')
  query(@Query() query: SampleQueryDto) {
    return { campusId: query.campusId, type: typeof query.campusId, keyword: query.keyword };
  }
}

describe('Express 호환 (쿼리 파싱)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ controllers: [CompatController] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterAll(() => app.close());

  it('스칼라 쿼리가 DTO에서 숫자로 변환된다', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/compat/query?campusId=3&keyword=학식')
      .expect(200);

    expect(res.body).toEqual({ campusId: 3, type: 'number', keyword: '학식' });
  });

  it('숫자가 아닌 값은 400이다', async () => {
    await request(app.getHttpServer()).get('/api/compat/query?campusId=abc').expect(400);
  });

  it('필수 쿼리가 없으면 400이다', async () => {
    await request(app.getHttpServer()).get('/api/compat/query').expect(400);
  });
});
```

- [ ] **Step 3: 현재 버전에서 두 테스트가 통과하는지 확인**

Run: `cd /Users/dongho/Desktop/Github/Server-Node && pnpm --filter @connectgnu/api exec jest cache-key.decorator.spec express-compat.spec 2>&1 | tail -25`
Expected: `Tests: 9 passed, 9 total` (캐시 6 + 쿼리 3). 실패하면 현재 동작을 잘못 가정한 것이므로 실패 메시지를 보고 **테스트를 현재 실제 동작에 맞게 고친다**(단, 위 6개 의미는 유지). 어떻게 고쳤는지 ledger에 적는다.

- [ ] **Step 4: 테스트가 실제로 잡아내는지 확인 (의도적 훼손)**

`apps/api/src/api/common/decorators/cache-key.decorator.ts`의 `if (cached !== null && cached !== undefined) {`를 임시로 `if (false) {`로 바꾸고 캐시 spec만 실행한다.
Run: `pnpm --filter @connectgnu/api exec jest cache-key.decorator.spec 2>&1 | grep -E "Tests:|✕"`
Expected: 첫 호출/키/Date/ttl 테스트가 실패(`✕`)한다. 확인 후 **반드시 원래대로 되돌린다**: `git -C /Users/dongho/Desktop/Github/Server-Node checkout -- apps/api/src/api/common/decorators/cache-key.decorator.ts`

- [ ] **Step 5: 전체 api 테스트와 lint**

Run: `cd /Users/dongho/Desktop/Github/Server-Node && pnpm --filter @connectgnu/api test 2>&1 | grep -E "^Tests:|^Test Suites:" && pnpm --filter @connectgnu/api lint:check 2>&1 | tail -5 && pnpm --filter @connectgnu/api knip 2>&1 | tail -5`
Expected: `Tests: 166 passed, 166 total`(157 + 9), lint와 knip 오류 없음.

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/api/common/decorators/cache-key.decorator.spec.ts apps/api/src/api/common/express-compat.spec.ts
git commit -m "✅ test: 캐시와 쿼리 파싱 동작 고정을 위한 특성 테스트 추가"
```

---

### Task 3: jest 통일 (api를 jest 30으로)

**Files:**
- Modify: `apps/api/package.json` (devDependencies의 jest, ts-jest, @types/jest)
- Modify: `pnpm-lock.yaml` (pnpm이 생성)
- Delete: `.npmrc`
- Modify: `apps/api/Dockerfile:18`, `apps/batch/Dockerfile:14` (`.npmrc` COPY 제거)

**Interfaces:**
- Consumes: Task 2의 spec 파일 (회귀 신호)
- Produces: api가 batch와 같은 jest 30 계열을 사용

- [ ] **Step 1: jest 30에서 제거된 별칭 매처 사용 여부 확인**

Run: `cd /Users/dongho/Desktop/Github/Server-Node/apps/api && grep -rnE "toBeCalled|toThrowError|lastCalledWith|nthCalledWith|toReturn(Times|With)?\(|toBeCalledTimes|toBeCalledWith" src | head`
Expected: 출력 없음. 있으면 `toHaveBeenCalled`, `toThrow`, `toHaveBeenLastCalledWith`, `toHaveBeenNthCalledWith`, `toHaveReturned*`로 바꾼다.

- [ ] **Step 2: api의 jest 계열 버전을 batch와 같은 범위로 변경**

`apps/api/package.json`의 devDependencies를 다음으로 바꾼다 (batch의 지정과 동일).
```json
"@types/jest": "^30.0.0",
"jest": "^30.0.0",
"ts-jest": "^29.2.5",
```
(기존 `"@types/jest": "29.5.1"`, `"jest": "29.5.0"`, `"ts-jest": "29.1.0"` 대체)

- [ ] **Step 3: 설치하고 api 테스트 실행**

Run: `cd /Users/dongho/Desktop/Github/Server-Node && pnpm install --config.confirmModulesPurge=false 2>&1 | tail -8 && pnpm --filter @connectgnu/api test 2>&1 | grep -E "^Tests:|^Test Suites:|✕|●" | head -20`
Expected: `Tests: 166 passed, 166 total`. 실패가 있으면 jest 30 변경점(`--testPathPattern` → `--testPathPatterns`, fake timers, `jest.mock` 호이스팅 등)을 `systematic-debugging`으로 원인 확인 후 최소 수정한다. 수정마다 ledger에 적는다.

- [ ] **Step 4: `.npmrc` 제거 후 두 앱 테스트로 충돌이 없는지 확인**

Run:
```bash
cd /Users/dongho/Desktop/Github/Server-Node && git rm -q .npmrc
pnpm install --config.confirmModulesPurge=false 2>&1 | tail -5
pnpm --filter @connectgnu/api test 2>&1 | grep -E "^Tests:"
pnpm --filter @connectgnu/batch test 2>&1 | grep -E "^Tests:"
pnpm --filter @connectgnu/api exec jest --showConfig 2>/dev/null | grep -E "jest-environment-node" | head -2
pnpm --filter @connectgnu/batch exec jest --showConfig 2>/dev/null | grep -E "jest-environment-node" | head -2
```
Expected: api `166 passed`, batch `87 passed`. 두 `--showConfig`의 `jest-environment-node` 경로가 모두 `30.x`를 가리킨다. batch가 실패하면(`clearMocksOnScope is not a function`) `.npmrc` 제거를 되돌리고(`git restore --staged --worktree .npmrc`) 원인을 확인한다. 이 경우 jest 버전이 아직 하나로 통일되지 않은 것이다.

- [ ] **Step 5: Dockerfile에서 `.npmrc` COPY 제거**

`apps/api/Dockerfile:18`:
`COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./` → `COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./`

`apps/batch/Dockerfile:14`도 같은 방식으로 `.npmrc`를 제거한다.

Run: `cd /Users/dongho/Desktop/Github/Server-Node && grep -n "npmrc" apps/api/Dockerfile apps/batch/Dockerfile; docker build -q -f apps/api/Dockerfile --target prod -t nest11-api:t3 . >/dev/null && docker build -q -f apps/batch/Dockerfile --target prod -t nest11-batch:t3 . >/dev/null && echo BUILD_OK`
Expected: `grep` 출력 없음, `BUILD_OK`.

- [ ] **Step 6: 루트 테스트와 lint, Commit**

Run: `cd /Users/dongho/Desktop/Github/Server-Node && pnpm test 2>&1 | grep -E "^Tests:|exit|ERR" ; pnpm --filter @connectgnu/api lint:check 2>&1 | tail -3`
Expected: 모든 워크스페이스 통과.

```bash
git add apps/api/package.json pnpm-lock.yaml apps/api/Dockerfile apps/batch/Dockerfile
git commit -m "⬆️ deps: api를 jest 30으로 올리고 .npmrc의 jest 예외 제거"
```
(`.npmrc` 삭제는 `git rm`으로 이미 스테이징돼 있다. `git status`로 포함 여부를 확인한다.)

---

### Task 4: TypeScript, @types/node, reflect-metadata 통일

**Files:**
- Modify: `apps/api/package.json`
- Modify: `pnpm-lock.yaml`

**Interfaces:**
- Consumes: Task 3 완료 상태
- Produces: api의 `typescript`, `@types/node`, `reflect-metadata`가 batch와 같은 범위

- [ ] **Step 1: 버전 변경**

`apps/api/package.json`:
- `"typescript": "=5.5.3"` → `"typescript": "^5.7.3"`
- `"@types/node": "18.16.12"` → `"@types/node": "^22.10.7"`
- `"reflect-metadata": "^0.1.13"` → `"reflect-metadata": "^0.2.2"`

- [ ] **Step 2: 설치하고 빌드, 테스트, lint, knip 확인**

Run:
```bash
cd /Users/dongho/Desktop/Github/Server-Node && pnpm install --config.confirmModulesPurge=false 2>&1 | tail -5
pnpm --filter @connectgnu/api build 2>&1 | tail -15
pnpm --filter @connectgnu/api test 2>&1 | grep -E "^Tests:"
pnpm --filter @connectgnu/api lint:check 2>&1 | tail -8
pnpm --filter @connectgnu/api knip 2>&1 | tail -5
```
Expected: 빌드 오류 없음, `Tests: 166 passed`, lint 오류 없음. `@typescript-eslint` 7이 TS 5.9에 대해 "SUPPORTED TYPESCRIPT VERSIONS" 경고를 출력할 수 있다. **경고는 허용**하되(오류가 아님) ledger에 `Ruling: typescript-eslint 7 경고 허용 — 8 상향은 eslint/prettier 별도 작업 범위`로 기록한다. 새 타입 오류가 나오면(`@types/node` 22의 변경 등) 최소 수정한다.

- [ ] **Step 3: 설치된 버전 확인**

Run: `cd /Users/dongho/Desktop/Github/Server-Node && pnpm --filter @connectgnu/api exec tsc -v && pnpm --filter @connectgnu/batch exec tsc -v`
Expected: 두 앱 모두 `Version 5.9.x`.

- [ ] **Step 4: Commit**

```bash
git add apps/api/package.json pnpm-lock.yaml
git commit -m "⬆️ deps: api의 TypeScript, @types/node, reflect-metadata를 batch와 통일"
```

---

### Task 5: Nest 11 본체와 주변 패키지 상향

`@nestjs/cache-manager` 3이 `cache-manager` 6 이상을 요구하므로 캐시 패키지도 이 Task에서 함께 올린다. 캐시 코드 수정이 필요하면 Task 6에서 하되, 컴파일이 안 되면 이 Task의 커밋에 포함하고 근거를 ledger에 적는다.

**Files:**
- Modify: `apps/api/package.json`
- Modify: `pnpm-lock.yaml`
- Modify (필요 시): 컴파일 오류가 나는 `apps/api/src/**` 파일

**Interfaces:**
- Consumes: Task 2의 특성 테스트, Task 4 완료 상태
- Produces: api가 Nest 11.1.x와 호환 패키지를 사용

- [ ] **Step 1: 의존성 변경**

`apps/api/package.json`을 다음과 같이 바꾼다.

dependencies:
- `@nestjs/cache-manager`: `^3.0.0`
- `@nestjs/common`: `^11.0.1`
- `@nestjs/config`: `^4.0.4`
- `@nestjs/core`: `^11.0.1`
- `@nestjs/platform-express`: `^11.0.1`
- `@nestjs/swagger`: `^11.0.0`
- `@nestjs/typeorm`: `^11.0.1`
- `cache-manager`: `^7.0.0`

devDependencies:
- `@nestjs/cli`: `^11.0.0`
- `@nestjs/schematics`: `^11.0.0`
- `@nestjs/testing`: `^11.0.1`
- `@types/express`: `^5.0.0`

변경하지 않는 항목: `typeorm`, `nest-winston`, `@sentry/*`, `class-validator`, `class-transformer`, `cookie-parser`, `argon2`.

- [ ] **Step 2: 설치와 peer 경고 확인**

Run: `cd /Users/dongho/Desktop/Github/Server-Node && pnpm install --config.confirmModulesPurge=false 2>&1 | grep -iE "warn|ERR|peer|unmet" | head -20`
Expected: api 관련 `unmet peer` 오류가 없다. 있으면 어떤 패키지의 어떤 범위가 맞지 않는지 적고 해당 패키지의 지원 버전으로 조정한다(예상 외 상황이므로 ledger에 `Ruling:`으로 기록).

- [ ] **Step 3: 빌드**

Run: `pnpm --filter @connectgnu/api build 2>&1 | tail -30`
Expected: 오류 없음. 오류가 나면 메시지를 읽고 최소 수정한다. 예상되는 후보는 다음과 같다.
- `import { Cache } from '@nestjs/cache-manager'`의 타입 불일치 → `Cache`가 `get<T>`가 `Promise<T | undefined>`를 돌려주므로 호출부에서 `null` 비교는 그대로 유효하다(`cache-key.decorator.ts`).
- `@types/express` 5로 인한 `req.cookies`, `Response` 타입 오류 (`admin-auth.controller.ts`, `admin-session.cookie.ts`)
- `@nestjs/swagger` 11의 데코레이터 시그니처 변화

- [ ] **Step 4: 특성 테스트와 전체 테스트**

Run:
```bash
pnpm --filter @connectgnu/api exec jest cache-key.decorator.spec express-compat.spec 2>&1 | grep -E "Tests:|✕|●" | head -20
pnpm --filter @connectgnu/api test 2>&1 | grep -E "^Tests:|^Test Suites:|✕" | head
```
Expected: 특성 테스트 9개 통과, 전체 `166 passed`. 실패하면 **그 실패가 곧 동작 변화**이므로 `systematic-debugging`으로 원인을 확인한다. 캐시 테스트 실패는 Task 6에서 처리한다. 쿼리 테스트가 실패하면 Express 5의 쿼리 파서 차이이므로 `main.ts` 쪽 설정으로 보정할지 DTO를 고칠지 판단하고 ledger에 기록한다.

- [ ] **Step 5: lint, knip**

Run: `pnpm --filter @connectgnu/api lint:check 2>&1 | tail -8 && pnpm --filter @connectgnu/api knip 2>&1 | tail -8`
Expected: 오류 없음. knip이 새 미사용 의존성을 보고하면(예: 사용하지 않게 된 패키지) 제거하거나 knip 설정에 근거를 남긴다.

- [ ] **Step 6: batch에 영향이 없는지 확인**

Run: `pnpm --filter @connectgnu/batch test 2>&1 | grep -E "^Tests:" && pnpm --filter @connectgnu/batch build 2>&1 | tail -3`
Expected: `87 passed`, 빌드 성공.

- [ ] **Step 7: Commit**

```bash
git add apps/api/package.json pnpm-lock.yaml apps/api/src
git commit -m "⬆️ deps: api를 Nest 11과 호환 패키지로 상향"
```

---

### Task 6: 캐시 계층 정리와 런타임 동작 검증

Task 5에서 특성 테스트가 이미 통과했고 코드 수정이 필요 없다면, Step 1은 "수정 없음"을 ledger에 적고 건너뛴다. 이 Task의 핵심은 실제 서버 기동과 OpenAPI 비교다.

**Files:**
- Modify (필요 시): `apps/api/src/api/common/decorators/cache-key.decorator.ts`, `apps/api/src/app.module.ts`, `apps/api/src/main.ts`

**Interfaces:**
- Consumes: Task 5 완료 상태, Task 1의 `$SCRATCH/smoke.sh`와 `openapi.before.json`
- Produces: `$SCRATCH/baseline/openapi.after.json`, `health.after.json`

- [ ] **Step 1: 캐시 동작 점검**

Task 5의 특성 테스트 결과를 본다. 통과했으면 코드 수정 없이 넘어간다. 실패했다면 실패한 케이스에 맞춰 `cache-key.decorator.ts`를 수정한다 (예: `get`이 `null` 대신 `undefined`를 주는 경우 비교는 이미 둘 다 처리하므로 변경 불필요, `set`의 ttl 인자 의미가 바뀐 경우만 수정). 수정 후 다시:
Run: `pnpm --filter @connectgnu/api exec jest cache-key.decorator.spec 2>&1 | grep -E "Tests:"`
Expected: `6 passed`.

- [ ] **Step 2: 서비스 단위 테스트의 mock 일관성 확인**

Run: `cd /Users/dongho/Desktop/Github/Server-Node/apps/api && grep -rn "CACHE_MANAGER" src --include=*.spec.ts -A4 | grep -E "get:|set:" | head`
Expected: 각 서비스 spec이 `get: jest.fn().mockResolvedValue(null)`처럼 mock한다. 이 mock은 새 `Cache` 타입과 무관하게 동작하므로 변경하지 않는다.

- [ ] **Step 3: 실제 서버 기동과 health, OpenAPI 저장**

Run: `/private/tmp/claude-501/s/654656308385/scratchpad/nest11/smoke.sh after`
Expected: `{"status":"ok","database":"up"}`와 OpenAPI 줄 수. 기동에 실패하면 `$SCRATCH/baseline/api-run-after.log`를 읽고 원인(예: `@nestjs/config` 4의 변화, Sentry 초기화, cache-manager 로딩)을 확인한다.

- [ ] **Step 4: OpenAPI 비교**

Run: `cd /private/tmp/claude-501/s/654656308385/scratchpad/nest11/baseline && diff openapi.before.json openapi.after.json | head -60; echo "diff_lines=$(diff openapi.before.json openapi.after.json | wc -l)"`
Expected: `diff_lines=0`이 이상적이다. 차이가 있으면 각 차이를 분류한다. (a) 버전 문자열이나 정렬 같은 무해한 차이는 ledger에 적는다. (b) 경로, 스키마, 파라미터, 보안 설정이 바뀐 경우는 swagger 11의 변화이므로 해당 데코레이터를 조정해 원래 출력으로 맞추거나, 의도된 개선이면 사용자에게 알린다.

- [ ] **Step 5: 쿠키 인증 흐름 확인**

Run: `pnpm --filter @connectgnu/api exec jest admin-auth.controller.spec 2>&1 | grep -E "Tests:|✕"`
Expected: 모두 통과 (Set-Cookie의 `HttpOnly`, `SameSite=Lax`, `Path=/api/admin`, `Max-Age=86400` 검증 포함).

- [ ] **Step 6: 전체 검증과 Commit**

Run: `cd /Users/dongho/Desktop/Github/Server-Node && pnpm --filter @connectgnu/api test 2>&1 | grep -E "^Tests:" && pnpm --filter @connectgnu/api lint:check 2>&1 | tail -3 && pnpm --filter @connectgnu/api knip 2>&1 | tail -3`
Expected: `166 passed`, lint와 knip 오류 없음.

코드를 수정한 경우에만 Commit한다 (수정이 없으면 이 Step은 ledger 기록만 남긴다):
```bash
git add apps/api/src
git commit -m "♻️ refactor: cache-manager 7 변경에 맞춰 캐시 계층 수정"
```

---

### Task 7: pnpm catalog 전환

**Files:**
- Modify: `pnpm-workspace.yaml`
- Modify: `apps/api/package.json`, `apps/batch/package.json`
- Modify: `pnpm-lock.yaml`

**Interfaces:**
- Consumes: Task 6까지의 안정 상태
- Produces: 공통 패키지가 `pnpm-workspace.yaml`의 `catalog:`에 한 번만 정의되고 앱은 `"catalog:"`로 참조

- [ ] **Step 1: 현재 해석된 버전 확인 (catalog 값 결정용)**

Run:
```bash
cd /Users/dongho/Desktop/Github/Server-Node && for p in @nestjs/common @nestjs/core @nestjs/platform-express @nestjs/config @nestjs/typeorm @nestjs/cli @nestjs/schematics jest ts-jest @types/jest typescript @types/node reflect-metadata rxjs nest-winston winston; do
  printf "%-28s api=%s batch=%s\n" $p "$(node -e "const a=require('./apps/api/package.json');console.log(a.dependencies?.['$p']||a.devDependencies?.['$p']||'-')")" "$(node -e "const a=require('./apps/batch/package.json');console.log(a.dependencies?.['$p']||a.devDependencies?.['$p']||'-')")"
done
```
Expected: 공통 패키지의 지정 범위 표. 두 앱이 다른 범위를 쓰는 항목은 batch의 범위를 catalog 값으로 쓰되, 값이 다르면(예: `rxjs` api `^7.2.0` vs batch `^7.8.1`) 더 높은 범위를 쓴다.

- [ ] **Step 2: `pnpm-workspace.yaml`에 catalog 정의**

기존 `packages:` 아래에 추가한다 (값은 Step 1의 표를 따른다. 아래는 예상값이며 표와 다르면 표를 따른다).
```yaml
packages:
  - 'apps/*'
  - 'libs/*'

catalog:
  '@nestjs/common': ^11.0.1
  '@nestjs/core': ^11.0.1
  '@nestjs/platform-express': ^11.0.1
  '@nestjs/config': ^4.0.4
  '@nestjs/typeorm': ^11.0.1
  '@nestjs/cli': ^11.0.0
  '@nestjs/schematics': ^11.0.0
  '@types/jest': ^30.0.0
  '@types/node': ^22.10.7
  jest: ^30.0.0
  ts-jest: ^29.2.5
  typescript: ^5.7.3
  reflect-metadata: ^0.2.2
  rxjs: ^7.8.1
  nest-winston: ^1.10.2
  winston: ^3.17.0
```
`@nestjs/testing`은 api만 쓰므로 catalog에 넣지 않는다.

- [ ] **Step 3: 두 앱의 `package.json`에서 해당 항목을 `"catalog:"`로 교체**

예: `"@nestjs/common": "^11.0.1"` → `"@nestjs/common": "catalog:"`. catalog에 넣은 모든 항목을 api와 batch 양쪽에서 바꾼다. 한쪽 앱에만 있는 패키지는 바꾸지 않는다.

- [ ] **Step 4: 설치와 lockfile 재생성, 해석 버전이 변하지 않았는지 확인**

Run:
```bash
cd /Users/dongho/Desktop/Github/Server-Node && cp pnpm-lock.yaml /private/tmp/claude-501/s/654656308385/scratchpad/nest11/lock.before-catalog.yaml
pnpm install --config.confirmModulesPurge=false 2>&1 | tail -6
pnpm install --frozen-lockfile --config.confirmModulesPurge=false 2>&1 | tail -3
git diff --stat pnpm-lock.yaml | tail -2
```
Expected: 두 번째 `--frozen-lockfile` 설치가 성공한다. 해석된 패키지 버전은 변하지 않아야 하므로(lockfile의 `catalogs:` 섹션 추가와 specifier 표기만 변경) `snapshots:` 섹션의 diff가 없거나 극히 작다. 패키지 해석 버전이 바뀌었다면 그 이유(catalog 범위가 더 높은 값)를 확인하고 ledger에 적는다.

- [ ] **Step 5: Docker 빌드와 `pnpm deploy` 검증**

Run:
```bash
cd /Users/dongho/Desktop/Github/Server-Node && docker build -f apps/api/Dockerfile --target prod -t nest11-api:t7 . 2>&1 | tail -6; docker build -f apps/batch/Dockerfile --target prod -t nest11-batch:t7 . 2>&1 | tail -6
docker build -f apps/api/Dockerfile --target dev -t nest11-api-dev:t7 . 2>&1 | tail -3
```
Expected: 세 빌드 모두 성공. `pnpm deploy`가 `catalog:`를 해석하지 못해 실패하면(예: `ERR_PNPM_...catalog`), 이는 pnpm 9.9.0 제약이므로 **Ruling**: catalog 전환을 이 Task에서 되돌리고(`git checkout -- pnpm-workspace.yaml apps/*/package.json pnpm-lock.yaml`), 버전 범위를 두 앱에서 동일하게 맞추는 것으로 마무리한다. 이 경우 스펙의 5.1 항목이 미완료임을 최종 보고에 적는다.

- [ ] **Step 6: 두 앱 전체 검증**

Run:
```bash
cd /Users/dongho/Desktop/Github/Server-Node
for app in api batch; do for t in lint:check knip test build; do pnpm --filter @connectgnu/$app $t > /dev/null 2>&1; echo "$app $t exit=$?"; done; done
pnpm test 2>&1 | grep -E "^Tests:"
```
Expected: 8개 모두 `exit=0`, 루트 `pnpm test` 통과.

- [ ] **Step 7: Commit**

```bash
git add pnpm-workspace.yaml apps/api/package.json apps/batch/package.json pnpm-lock.yaml
git commit -m "🔧 chore: 공통 의존성 버전을 pnpm catalog로 통합"
```

---

### Task 8: 최종 검증과 마무리

**Files:**
- 코드 변경 없음 (검증 중 문제가 발견되면 해당 Task의 파일을 수정)

**Interfaces:**
- Consumes: Task 1의 baseline 산출물
- Produces: 비교 결과 (PR 설명에 사용)

- [ ] **Step 1: 테스트 수와 빌드 결과를 기준선과 비교**

Run:
```bash
cd /Users/dongho/Desktop/Github/Server-Node && B=/private/tmp/claude-501/s/654656308385/scratchpad/nest11/baseline
for app in api batch; do pnpm --filter @connectgnu/$app test 2>&1 | grep -E "^Tests:" | sed "s/^/$app after: /"; grep -E "^Tests:" $B/$app-test.log | sed "s/^/$app before: /"; done
```
Expected: api before 157 → after 166 (특성 테스트 9개 추가분), batch 87 → 87.

- [ ] **Step 2: 실제 Docker 이미지 기동과 health**

Run:
```bash
cd /Users/dongho/Desktop/Github/Server-Node
docker build -q -f apps/api/Dockerfile --target prod -t nest11-api:final . >/dev/null && docker build -q -f apps/batch/Dockerfile --target prod -t nest11-batch:final . >/dev/null && echo BUILD_OK
docker start nest11-pg >/dev/null
docker network inspect nest11-net >/dev/null 2>&1 || docker network create nest11-net >/dev/null
docker network connect nest11-net nest11-pg 2>/dev/null || true
docker run -d --name nest11-api-final --network nest11-net -p 13112:3000 \
  -e DB_HOST=nest11-pg -e DB_PORT=5432 -e DB_USERNAME=postgres -e DB_PASSWORD=pw -e DB_DATABASE=app -e NODE_ENV=production nest11-api:final >/dev/null
for i in $(seq 1 30); do curl -sf localhost:13112/api/health && break; sleep 1; done; echo
docker logs nest11-api-final 2>&1 | tail -5
```
Expected: `BUILD_OK`, `{"status":"ok","database":"up"}`. 포트 3000이 이미지 내부 포트와 다르면 `docker inspect`로 `EXPOSE`/`PORT`를 확인해 맞춘다.

- [ ] **Step 3: argon2 네이티브 모듈과 batch 기동 확인**

Run:
```bash
docker exec nest11-api-final node -e "require('argon2').hash('x').then(h=>console.log('argon2 ok', h.length))"
docker run -d --name nest11-batch-final --network nest11-net \
  -e DB_HOST=nest11-pg -e DB_PORT=5432 -e DB_USERNAME=postgres -e DB_PASSWORD=pw -e DB_DATABASE=app -e NODE_ENV=production nest11-batch:final >/dev/null
sleep 8; docker inspect nest11-batch-final --format '{{.State.Status}} restarts={{.RestartCount}}'; docker logs nest11-batch-final 2>&1 | tail -4
```
Expected: `argon2 ok <숫자>`, batch `running restarts=0`. (DB에 테이블이 없어 스케줄 작업이 쿼리 오류 로그를 낼 수 있다. 기동 자체가 유지되는지가 기준이며, 기준선(Task 1의 이전 상태)에서도 같은 로그가 나왔는지는 `nest11-batch:before`를 같은 방식으로 실행해 비교한다.)

- [ ] **Step 4: 이미지 파일 목록 비교**

Run:
```bash
B=/private/tmp/claude-501/s/654656308385/scratchpad/nest11/baseline
for app in api batch; do
  docker run --rm --entrypoint sh nest11-$app:final -c 'ls /app/dist | head -50; ls /app/node_modules | wc -l' > $B/image-$app.after.txt
  docker image inspect nest11-$app:final --format '{{.Size}}' >> $B/image-$app.after.txt
  echo "== $app"; diff $B/image-$app.before.txt $B/image-$app.after.txt | head -20
done
```
Expected: `dist` 파일 목록은 동일하고, `node_modules` 개수와 이미지 크기는 달라질 수 있다(의존성 상향). `dist`에 파일이 빠지거나 `admin`, `tsx` 등 불필요한 패키지가 생기지 않았는지 본다.

- [ ] **Step 5: 임시 리소스 정리**

내가 만든 컨테이너, 네트워크, 이미지만 지운다.
Run:
```bash
docker rm -f nest11-api-final nest11-batch-final nest11-pg >/dev/null 2>&1
docker network rm nest11-net >/dev/null 2>&1
docker rmi nest11-api:before nest11-batch:before nest11-api:t3 nest11-batch:t3 nest11-api:t7 nest11-batch:t7 nest11-api-dev:t7 nest11-api:final nest11-batch:final >/dev/null 2>&1; echo cleaned
```
Expected: `cleaned`. 사용자의 다른 컨테이너는 건드리지 않는다.

- [ ] **Step 6: 최종 작업 트리 확인**

Run: `cd /Users/dongho/Desktop/Github/Server-Node && git status --porcelain | head -5 && git log --oneline dev..HEAD`
Expected: 작업 트리가 깨끗하고, 스펙, 특성 테스트, jest, TS, Nest 11, (캐시), catalog 커밋이 순서대로 보인다.

- [ ] **Step 7: 후속 확인 사항 정리 (사용자에게 전달)**

최종 보고에 아래를 포함한다.
- `.github/workflows/*.yml`의 `.npmrc` 경로 필터가 남아 있다(파일 삭제로 무해하지만 정리 대상, `.github/`는 수정하지 않았음).
- `@typescript-eslint` 7과 TS 5.9의 지원 버전 경고 여부.
- PR 설명에 쓸 비교표(테스트 수, OpenAPI diff, 이미지 비교).
- push와 PR 생성은 사용자 확인 후 진행한다.

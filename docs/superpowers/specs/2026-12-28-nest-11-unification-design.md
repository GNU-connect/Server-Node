# Nest 11 및 jest 버전 통일 설계

작성일: 2026-12-28
상태: 설계 확정 (구현 계획 작성 전)
선행 작업: pnpm workspace 전환 (#121, 병합 완료)
후속 작업: apps/ 내부 DDD 정리와 `libs/` 추출 (③단계)

## 1. 배경과 목표

pnpm workspace로 합친 뒤, api와 batch가 같은 패키지를 서로 다른 버전으로 쓰는 문제가 남았다. workspace 전환 때 이 차이로 `jest-environment-node` 충돌이 실제로 발생했고, `.npmrc`의 `hoist-pattern` 예외로 임시 방어했다.

**목표**
- api(Nest 9)를 batch(Nest 11)와 같은 메이저로 맞춘다.
- 두 앱이 공통으로 쓰는 jest, TypeScript 등의 버전을 하나로 통일한다.
- 통일된 버전을 한 곳에서 관리해 불일치가 다시 생기지 않게 한다.
- `.npmrc`의 jest 예외를 제거한다.

**성공 기준**
1. api, batch의 lint, knip, test, build가 모두 통과하고 테스트 수가 기준선(api 157, batch 87)과 같다.
2. 실제 Docker 이미지로 api와 batch가 기동하고 `/api/health`가 200을 반환한다.
3. CI의 모든 체크(Docker Build Check 포함)가 통과한다.
4. `.npmrc`에서 `hoist-pattern[]=!jest-environment-node` 예외를 지워도 두 앱의 테스트가 통과한다.

## 2. 범위

### 포함
- Nest 11 통일 및 이에 필요한 주변 라이브러리 상향
- jest 30 통일
- TypeScript 5.9, `@types/node` 22, `reflect-metadata` 0.2 통일
- pnpm catalog 도입
- `cache-manager` 변경에 따른 api 코드 수정

### 제외 (별도 작업)
| 항목 | 이유 |
| --- | --- |
| Nest 12 | 출시 초기이고 Sentry 11, nest-winston 2 등 연쇄 상향이 필요하다. 11 통일이 안정된 뒤 앱 전체를 한 번에 올린다. |
| api의 typeorm 1.0 | Nest 11과 독립적이다(`@nestjs/typeorm` 11이 0.3, 1.0 둘 다 지원). 변경 원인을 분리하기 위해 0.3.x를 유지한다. 공용 엔티티를 추출하는 ③단계 전에 맞춘다. |
| eslint 9, prettier 3 | flat config 전환과 대규모 재포맷이 따라온다. ③단계에서 공용 설정과 함께 정리한다. |
| TypeScript 7 | 최신 메이저이나 5.9로 통일한다. |

## 3. 현재 상태 (pnpm-lock.yaml 실제 해석 버전)

| | api | batch |
| --- | --- | --- |
| NestJS | 9.4.3 | 11.1.26 |
| typeorm | 0.3.28 | 1.0.0 |
| jest / ts-jest / @types/jest | 29.5.0 / 29.1.0 / 29.5.1 | 30.4.2 / 29.4.11 / 30.0.0 |
| TypeScript | 5.5.3 | 5.9.3 |
| @types/node | 18.16.12 | 22.19.21 |
| reflect-metadata | 0.1.14 | 0.2.2 |
| eslint / prettier | 8.57.1 / 2.8.8 | 9.39.4 / 3.8.4 |
| @types/express | 4.17.25 | (없음) |

## 4. 호환 분석 (api를 Nest 11로 올릴 때)

peer dependency 범위를 npm 레지스트리에서 확인한 결과다.

| 패키지 | 현재 | 현재 버전의 지원 범위 | 조치 |
| --- | --- | --- | --- |
| `@nestjs/common`, `core`, `platform-express`, `testing` | 9.4.3 | - | 11.1.x |
| `@nestjs/cli`, `@nestjs/schematics` | 9.x | - | 11.x (Node 20.11 이상 필요) |
| `@nestjs/swagger` | 7.4.2 | Nest 9, 10만 | 11.x |
| `@nestjs/config` | 3.3.0 | Nest 8~10만 | 4.x |
| `@nestjs/typeorm` | 10.0.2 | Nest 8~10만 | 11.x (typeorm 0.3 호환) |
| `@nestjs/cache-manager` | 2.3.0 | Nest 9, 10, `cache-manager` 5 이하 | 3.x, `cache-manager` 6 이상 필요 |
| `nest-winston` | 1.10.2 | Nest 11까지 지원 | 변경 없음 |
| `@sentry/nestjs` | 10.51.0 | Nest 11까지 지원 | 변경 없음 |
| `typeorm` | 0.3.28 | `@nestjs/typeorm` 11이 0.3 지원 | 변경 없음 |
| `ts-jest` | 29.1.0 | jest 29만 | 29.4.x (jest 29, 30 지원) |
| `@types/express` | 4.x | Nest 11은 Express 5 | 5.x |

운영 환경은 Node 24(`node:24.22.1-slim`)라 Nest 11의 Node 요구사항을 충족한다.

## 5. 설계

### 5.1 버전 단일 관리 (pnpm catalog)
`pnpm-workspace.yaml`에 `catalog:` 항목을 두고, 두 앱이 공통으로 쓰는 패키지를 한 번만 정의한다. 각 앱의 `package.json`은 `"@nestjs/common": "catalog:"`처럼 참조한다.

- 대상: Nest 계열(common, core, platform-express, testing, cli, schematics, config, typeorm), jest, ts-jest, `@types/jest`, typescript, `@types/node`, `reflect-metadata`, `rxjs`, `nest-winston`, `winston`
- 한쪽 앱만 쓰는 패키지(api의 swagger, cache-manager, sentry, batch의 schedule, cheerio 등)는 catalog에 넣지 않고 각 앱에 둔다.
- pnpm 9.9.0이 catalog를 지원한다(9.5 이상).
- Docker 빌드의 `pnpm install --frozen-lockfile`과 `pnpm deploy`가 catalog 참조를 올바르게 해석하는지 검증한다.

### 5.2 작업 순서
커밋을 단계별로 나눠, 문제가 생기면 해당 단계만 되돌린다. 매 단계 끝에서 api, batch 테스트를 실행한다.

1. **jest 통일**: api를 jest 30, ts-jest 29.4, `@types/jest` 30으로 올린다. 통과를 확인한 뒤 `.npmrc`의 jest 예외를 제거하고 두 앱 테스트를 재확인한다.
2. **TypeScript, @types/node, reflect-metadata 통일**: 5.9, 22, 0.2.
3. **Nest 11 본체와 주변 패키지**: 4절의 표대로 한 번에 올리고, 컴파일 오류를 수정한다. 이 단계에서 `cache-manager`는 호환 가능한 상태까지만 맞춘다.
4. **캐시 계층 수정**: `cache-manager` 6 이상의 변경(Keyv 기반)에 맞춰 api의 캐시 사용 코드를 수정하고 테스트를 보강한다.
5. **catalog 전환**: 5.1대로 버전을 한 곳으로 모으고 lockfile을 재생성한다.

3단계와 4단계는 `@nestjs/cache-manager` 3이 `cache-manager` 6 이상을 요구해 분리가 어려울 수 있다. 분리할 수 없으면 한 커밋으로 합치고 구현 계획에서 근거를 남긴다.

### 5.3 영향 지점과 대응

| 영역 | 위치 | 위험 | 대응 |
| --- | --- | --- | --- |
| 캐시 | `app.module.ts`의 `CacheModule.register`, `cafeterias.service.ts`의 `CACHE_MANAGER` 사용, `cache-key.decorator.ts` | `cache-manager` 6 이상은 저장소 구조와 API가 바뀐다. ttl 단위와 `get`/`set` 반환 방식 확인이 필요하다. | 구현 전에 사용 코드를 전부 읽고, 실제 get/set/만료 동작을 검증하는 테스트를 먼저 작성한다. |
| Express 5 | `main.ts`의 `cookieParser` 사용, 어드민 인증 | `import * as cookieParser` 방식과 쿠키 처리 | `admin-auth.controller.spec.ts`를 포함한 인증 테스트를 확인하고, 실제 서버에서 쿠키 설정을 확인한다. |
| Express 5 경로 문법 | 컨트롤러, 미들웨어 | 와일드카드 문법 변경 | api 코드를 확인한 결과 와일드카드 라우트는 없다. 구현 시 재확인한다. |
| swagger | `main.ts`의 문서 설정, 컨트롤러 데코레이터 | 메이저 상향에 따른 출력 변경 | 상향 전후 OpenAPI JSON을 저장해 diff로 비교한다. |
| 테스트 | api 157개 | jest 30 동작 변경 | 단계 1에서 단독으로 확인한다. |

### 5.4 빌드와 배포
- `apps/api/Dockerfile`, `apps/batch/Dockerfile`은 구조 변경 없이 새 lockfile을 그대로 사용한다. catalog 전환 후 이미지 빌드가 되는지 검증한다.
- CI 워크플로(`.github/`)는 수정하지 않는다. 경로나 명령 변경이 필요해지면 구현을 멈추고 확인을 받는다.
- 배포는 기존 CD가 그대로 처리한다. 롤백은 `${github.sha}` 이미지 태그로 한다.

## 6. 검증 계획

**기준선 (변경 전, dev 기준)**
- api, batch의 lint, knip, test, build 결과와 테스트 수(api 157, batch 87)
- api의 OpenAPI JSON 저장
- Docker 이미지 파일 목록과 크기

**변경 후**
- 각 작업 단계마다 해당 앱의 테스트 실행
- 최종: 두 앱의 lint, knip, test, build, 루트 `pnpm test`
- OpenAPI JSON diff (의도하지 않은 변경 없음)
- 로컬 Docker로 api와 batch를 기동하고 `/api/health` 200 확인, 캐시가 적용되는 공개 API 호출 확인
- `.npmrc` 예외 제거 후에도 두 앱 테스트가 통과함을 확인
- PR의 모든 CI 체크 통과

## 7. 위험과 롤백
- 단계별 커밋이라 문제 구간만 되돌릴 수 있다.
- 운영 반영 후 문제가 생기면 이전 이미지 태그로 롤백한다. DB 스키마를 바꾸지 않으므로(`synchronize: false`, Supabase 마이그레이션 변경 없음) 코드 롤백만으로 복구된다.
- 캐시 동작 변경은 단위 테스트로 잡히지 않을 수 있으므로 5.3의 실제 동작 검증을 건너뛰지 않는다.

## 8. 후속 작업
- Nest 12 상향 (Sentry 11, nest-winston 2, cache-manager 최신 포함)
- api의 typeorm 1.0 상향
- eslint 9, prettier 3 통일 (③단계에서 공용 설정과 함께)
- ③단계: apps/ 내부 DDD 정리, `libs/` 추출

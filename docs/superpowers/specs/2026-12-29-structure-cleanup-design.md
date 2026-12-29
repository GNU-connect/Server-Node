# 폴더 구조 정리와 공통 설정 추출 설계 (③단계)

작성일: 2026-12-29
상태: 설계 확정 (구현 계획 작성 전)
선행 작업: pnpm workspace 전환(#121), Nest 11 및 jest 통일(#124), typeorm 1.1.4 통일(#125, 이 스펙 작성 시점에 리뷰 대기)
이 브랜치(`refactor/structure-cleanup`)는 #125의 브랜치 위에서 분기했다. #125가 머지되면 `dev` 기준으로 리베이스한다.

## 1. 배경과 목표

①(workspace)과 ②(버전 통일)로 앱 3개(`apps/api`, `apps/batch`, `apps/admin`)가 한 저장소에서 같은 의존성 버전을 쓰게 됐다. 남은 문제는 두 가지다.

- **설정과 코드가 앱마다 따로 있다.** 로거 모듈이 api와 batch에 사본으로 있고(차이는 서비스 이름과 줄바꿈뿐), tsconfig, prettier, eslint 설정도 앱마다 다르다. eslint는 api가 8(`.eslintrc.js`), batch가 9(flat config)이고 prettier는 api가 2, batch가 3이다. 그리고 두 앱의 prettier 설정이 다르다(api는 루트 `.prettierrc`: 폭 100, `arrowParens: avoid`, batch는 자체 설정: 폭 80).
- **batch의 폴더 규칙이 일관되지 않다.** 작업 폴더(`jobs/<작업>/`) 안에 `domain/`, `type/`이 있는데 파일이 1~2개뿐이고, 어떤 파일이 어디 들어가는지 기준이 모호하다. 작업마다 있는 곳과 없는 곳이 다르다.

**목표**
1. 공통 설정(tsconfig, eslint, prettier)을 `libs/config`로 모으고 api와 batch가 이를 참조한다.
2. eslint 9와 prettier 3으로 api와 batch를 통일한다(②에서 미뤄 둔 작업).
3. 로거를 `libs/logger`로 모아 중복을 없앤다.
4. batch의 작업 폴더를 같은 규칙으로 정리한다.

**성공 기준**
1. api, batch, admin의 lint, knip, test, build가 모두 통과하고 테스트 수가 기준선과 같다(api 167, batch 87, admin 126).
2. 구조 이동과 로거 추출은 동작을 바꾸지 않는다. 실제 Docker 이미지로 api와 batch가 기동하고 `/api/health`가 200이며 `database: up`이다.
3. 로거 출력 형식이 전후로 같다(서비스 이름 `connect-gnu`, `connect-gnu-batch` 유지).
4. CI의 모든 체크(Docker Build Check 포함)가 통과한다.

## 2. 범위

### 포함
- `libs/config`: 공통 tsconfig 기반 파일, eslint 설정, prettier 설정
- `libs/logger`: 공통 `LoggerModule`
- eslint 9(flat config)와 prettier 3 업그레이드와 그에 따른 포맷 변경
- batch의 `jobs/*/domain`, `jobs/*/type`, `scrape-run/domain` 평탄화
- Dockerfile과 workspace 설정의 `libs/` 대응

### 제외
- 엔티티 공유: api 13개, batch 7개의 엔티티는 정의가 서로 달라(컬럼 선언 방식, 관계, 기본값) 합치면 동작이 바뀔 수 있다. 앱마다 그대로 둔다.
- `scrape-run` 타입을 admin과 공유하는 작업
- api의 도메인 구조 변경(이미 `admin/public/internal` 아래 도메인별 DDD 4계층이다)
- admin의 설정과 구조(admin은 eslint와 prettier를 쓰지 않으며 Vite 설정이 따로 있다)
- Turborepo, `.env` 정리
- `.github/` 워크플로 수정(5절의 목록으로 사용자에게 전달)

## 3. 현재 상태 (as-is)

```
Server-Node/
  apps/
    api/    .eslintrc.js(eslint 8)   tsconfig.json(commonjs)   (.prettierrc 없음 → 루트 것 사용)
            src/infrastructure/{logger, type-orm}
    batch/  eslint.config.mjs(eslint 9)  tsconfig.json(nodenext)  .prettierrc(폭 80)
            src/infrastructure/logger
            src/batch/jobs/<작업>/{*.job,client,parser,repository}.ts, domain/, type/, __fixtures__/
            src/batch/scrape-run/{scrape-run.repository.ts, domain/}
    admin/
  .prettierrc (루트: 폭 100)
```

**tsconfig 차이 (그대로 공통화할 수 없는 부분)**

| 옵션 | api | batch |
|---|---|---|
| `module` | commonjs | nodenext |
| `target` | es2017 | ES2023 |
| `strictNullChecks` | false | true |
| `forceConsistentCasingInFileNames` | false | true |
| `isolatedModules`, `esModuleInterop` | 없음 | 있음 |

**로거 차이:** 두 `LoggerModule`은 `nestLike('connect-gnu', …)`와 `nestLike('connect-gnu-batch', …)` 인자, 그리고 포매터가 만든 줄바꿈만 다르다. 나머지는 같다.

## 4. 목표 상태 (to-be)

```
Server-Node/
  apps/{api,batch,admin}
  libs/
    config/      @connectgnu/config   tsconfig.base.json, eslint.config.mjs(공통 규칙), prettier.json
    logger/      @connectgnu/logger   LoggerModule.forRoot({ appName })
  pnpm-workspace.yaml      packages: apps/*, libs/*
```

### 4.1 `libs/config`
- **tsconfig.base.json:** 두 앱이 실제로 같은 옵션만 둔다(`declaration`, `removeComments`, `emitDecoratorMetadata`, `experimentalDecorators`, `allowSyntheticDefaultImports`, `sourceMap`, `skipLibCheck`, `incremental`, `noImplicitAny: false`, `strictBindCallApply: false`, `noFallthroughCasesInSwitch: false`, `types`). 위 표의 옵션은 앱 tsconfig에 남긴다. **`strictNullChecks`와 `module`을 통일하지 않는다**(동작과 컴파일 결과가 바뀐다).
- **eslint 공통 설정:** batch의 flat config를 바탕으로 한다(typescript-eslint `recommendedTypeChecked`, prettier 플러그인, `no-explicit-any` off, `no-floating-promises` warn, `no-unsafe-argument` warn). api는 현재 `recommended`(타입 정보를 쓰지 않는 규칙)에 `no-explicit-any`, `explicit-function-return-type`, `explicit-module-boundary-types` off를 쓰므로, 공통 설정은 두 앱의 차이를 옵션으로 받는다(앱별 override 가능).
- **prettier 설정:** 현재 루트 `.prettierrc`(api가 쓰는 설정)를 `libs/config`로 옮기고 루트와 앱이 이를 참조한다.
- **소비 방식:** 컴파일이 필요 없는 설정 파일 패키지다. 앱은 `devDependencies`에 `"@connectgnu/config": "workspace:*"`를 두고, `tsconfig.json`의 `extends`, `eslint.config.mjs`의 import, `package.json`의 `"prettier"` 키로 참조한다.

### 4.2 `libs/logger`
- **공개 API:** `LoggerModule.forRoot({ appName: string })` 동적 모듈. 내부는 현재 구현과 같은 winston Console transport(레벨 `silly`, `timestamp`와 `nestLike(appName, { prettyPrint: true })` 포맷)다. 현재 `NODE_ENV`에 따라 같은 값(`silly`)을 고르는 삼항식과 `ConfigService` 주입은 결과가 같으므로 없앤다(`forRoot`가 `ConfigService`에 의존하지 않는다).
- **빌드가 필요 없는 패키지로 만든다.** `src/index.js`(CommonJS)와 손으로 쓴 `src/index.d.ts`(타입 선언 몇 줄)로 구성한다. `LoggerModule`은 `@Module` 데코레이터 없이도 `{ module: LoggerModule, imports: [...] }` 형태의 동적 모듈로 쓸 수 있어 TypeScript 컴파일이 필요 없다.
  - 이유: CI는 `install → lint:check → knip → test → build` 순서로 실행되고 `.github`는 이번 작업에서 수정하지 않는다. 컴파일이 필요한 패키지라면 lint 단계에서 `@connectgnu/logger`의 타입이 없어 실패하고, Docker 단계마다 선빌드가 필요해진다. 빌드 산출물이 없으면 `pnpm deploy`가 `.gitignore`된 `dist`를 누락하는 문제도 생기지 않는다.
  - 비용: 로거 구현이 TypeScript 소스가 아니다. 26줄짜리 모듈이라 허용한다. 모듈이 커지면 빌드 방식으로 바꾼다.
- **의존성:** `@nestjs/common`, `nest-winston`, `winston`은 `peerDependencies`(와 테스트용 `devDependencies`)로 두고 catalog 버전을 쓴다.
- 두 앱의 `src/infrastructure/logger`는 삭제하고, `LoggerModule.forRoot({ appName: 'connect-gnu' })`(batch는 `'connect-gnu-batch'`)를 import한다.

### 4.3 batch 폴더 규칙
`domain/`과 `type/` 폴더를 없애고 파일을 작업 폴더 바로 아래로 올린다.

```
jobs/cafeteria/                         (현재 domain/, type/ 내용을 위로)
  cafeteria.job.ts   cafeteria.client.ts   cafeteria.parser.ts   cafeteria.repository.ts
  cafeteria.entity.ts   cafeteria-diet.entity.ts   parsed-cafeteria-menu.ts
  *.spec.ts   __fixtures__/
scrape-run/
  scrape-run.entity.ts   scrape-run.repository.ts
```
- 파일 이름은 바꾸지 않고 위치만 옮긴다. 이름 충돌은 없다(작업 폴더마다 이름이 다르다).
- import 경로만 수정한다. 클래스와 함수의 본문은 변경하지 않는다.
- `__fixtures__/`와 `*.spec.ts`는 그대로 둔다.

## 5. 영향 범위

**저장소 안에서 수정**
- `pnpm-workspace.yaml`: (`packages`에는 ①에서 이미 `libs/*`가 있다) 필요한 도구 버전을 catalog에 추가(`eslint`, `prettier`, `typescript-eslint`, `@eslint/js`, `globals`, `eslint-plugin-prettier`, `eslint-config-prettier`)
- `apps/api`, `apps/batch`: `package.json`, `tsconfig.json`, `eslint.config.mjs`(api는 `.eslintrc.js` 삭제 후 신규), 앱 `.prettierrc` 정리
- `apps/api/Dockerfile`, `apps/batch/Dockerfile`: manifests 단계에 `libs/*/package.json` 복사 추가, 빌드 단계에서 `libs/` 복사, `pnpm deploy`로 로거가 prod 이미지에 포함되도록 확인
- 루트 `.prettierrc`: `libs/config`로 이동하고 루트 `package.json`의 `"prettier"` 키가 가리키게 함
- knip 설정: `libs/*`를 workspace로 인식하도록 확인

**`.github`는 제가 수정할 수 없다. 사용자가 반영해야 할 것**
- `api-cd`, `batch-cd`의 `paths` 필터에 `libs/**` 추가. 안 하면 `libs/logger`만 바뀌었을 때 배포가 트리거되지 않는다.
- `api-ci`, `batch-ci`의 `paths` 필터에도 `libs/**` 추가(없으면 `libs/`만 바뀐 PR에서 CI가 돌지 않는다)
- 워크플로의 `.npmrc` 경로 항목은 이미 없는 파일을 가리키는 상태로 남아 있다(#124 이전부터의 사항)

## 6. 위험과 완화

| 위험 | 완화 |
|---|---|
| eslint 9 `recommendedTypeChecked`를 api에 적용하면 위반이 대량으로 나온다 | api는 기존 규칙 수준을 유지하는 옵션으로 시작한다. 새로 드러나는 규칙은 위반 수를 측정해, 많으면 `warn`으로 낮추고 사유를 남긴다. 규칙을 끄는 일은 기록하고 사용자에게 알린다 |
| prettier 설정 통일로 batch 56개 파일 중 30개가 재포맷된다(측정값) | 포맷 변경은 **별도 커밋**으로 분리해 구조 이동과 섞지 않는다. 포맷 커밋은 `git blame --ignore-rev`용으로 해시를 PR에 적는다 |
| prettier 3이 2와 다르게 출력하는 부분(예: 후행 쉼표 기본값) | 설정이 `trailingComma: all`로 명시되어 있어 영향이 작다. 업그레이드 직후 변경량을 측정한다 |
| `libs/logger`가 Docker prod 이미지에서 빠진다(`pnpm deploy`의 workspace 의존성 복사) | Dockerfile 변경 후 api와 batch 이미지를 실제로 빌드하고 기동해 로그 형식과 `/api/health`를 확인한다 |
| 구조 이동 중 import 누락 | `tsc` 빌드와 테스트 수 유지로 확인한다. 이동은 `git mv`로 해서 히스토리를 보존한다 |
| `libs/logger`의 `@nestjs/*` 인스턴스 중복 | `peerDependencies`로 두고, 앱에서 부팅해 `LoggerModule`이 주입되는지 확인한다 |

## 7. 진행 순서와 검증

각 단계는 독립된 커밋이며, 단계마다 lint, knip, test, build를 통과시킨다.

1. **기준선 수집:** 현재 상태의 lint, knip, test, build 결과와 테스트 수, 이미지 파일 목록, 로거 출력 샘플(api와 batch 각각 몇 줄)을 저장한다.
2. **batch 재포맷:** 루트 prettier 설정으로 batch를 먼저 재포맷하는 포맷 전용 커밋. 이후 모든 커밋이 린트 통과 상태를 유지하게 한다.
3. **`libs/config` 신설과 tsconfig 기반 공통화:** 도구 버전은 아직 그대로 둔다.
4. **eslint 9와 prettier 3 업그레이드:** 설정 공통화와 규칙 조정. prettier 3으로 달라지는 포맷이 있으면 별도 커밋으로 분리한다.
5. **`libs/logger` 추출과 Dockerfile 대응:** 로거 출력이 전후로 같은지 비교하고, Docker 이미지를 빌드해 기동한다.
6. **batch 폴더 평탄화:** `git mv` 후 import 수정. 테스트 수가 그대로여야 한다.
7. **전체 검증:** CI 순서대로 빈 체크아웃에서 실행, 이미지 기동, 최종 전체 검사. 사용자에게 5절의 `.github` 목록을 전달한다.

## 8. 열린 질문 없음
범위, 공통화 수준(엔티티 제외), 도구 업그레이드 포함, batch 규칙은 사용자와 확정했다.

# pnpm workspace 전환 및 디렉터리 재배치 설계

- 작성일: 2026-12-28
- 대상: 저장소 전체 구조, `.github/workflows/*`, 각 앱의 Dockerfile, `infra/` (구 `services/api/*`)
- 단계: 모노레포 전환 3단계 중 **① pnpm workspace 적용** (② Nest 버전 통일, ③ 구조 변경은 별도 스펙)

## 1. 목표

api, batch, admin 세 앱을 하나의 pnpm workspace로 묶고, 폴더를 `apps/`, `infra/` 기준으로 재배치한다. 이 단계에서는 **동작 변경 없이 위치와 설정만 바꾼다.**

성공 기준:

- 루트에서 `pnpm install` 한 번으로 세 앱의 의존성이 설치되고, 락 파일은 루트 `pnpm-lock.yaml` 하나만 남는다.
- 세 앱 모두 이동 전과 같은 lint, test, build 결과를 낸다. (테스트 통과 수, 빌드 성공)
- `connect-gnu-node`, `connect-gnu-batch` Docker 이미지가 이동 전과 같은 이름으로 빌드되고, 컨테이너가 기동해 헬스체크(`/api/health`)에 응답한다.
- CD가 서버에 복사하는 파일의 서버 내 위치가 이동 전과 같다. 서버에서 해야 할 작업은 없다.
- 기존 CI의 job 이름이 바뀌지 않는다. (브랜치 보호 규칙의 필수 체크 유지)

## 2. 범위

포함:

- 폴더 이동 (`git mv`로 히스토리 보존)
- 루트 `pnpm-workspace.yaml` 신설, 락 파일 통합, 패키지 이름 정리
- 각 앱 Dockerfile을 저장소 루트 context 기준으로 수정, 루트 `.dockerignore` 신설
- `.github/workflows` 중 api, batch, admin의 CI와 CD 경로 수정
- 루트 `package.json` 스크립트 정리, `supabase` CLI 스크립트와 의존성을 루트로 이동
- `docker-compose.dev.yml` 경로 수정
- `README.md`의 저장소 구조와 실행 방법 갱신
- PR에서 Docker 이미지를 push 없이 빌드만 하는 CI 단계 추가

제외:

- Nest 버전 통일 (② 스펙)
- 공용 `libs/*` 추출, DDD 폴더 정리 (③ 스펙)
- Turborepo 도입 (추후 별도 학습 후 결정)
- 코드(소스) 수정. 단, 이동으로 인해 깨지는 상대 경로가 있다면 그것만 수정
- `lint-staged.config.js` 부재 문제 (현재 dev에는 없으나 `.husky/pre-commit`이 호출함. 이번 작업의 대상이 아니며, 이동 후 pre-commit 동작만 확인해 보고한다)
- pnpm 10 업그레이드, prettier 설정 통일

## 3. 목표 구조

```
Server-Node/
├─ apps/
│   ├─ api/      ← services/api/app
│   ├─ batch/    ← services/api/batch
│   └─ admin/    ← admin
├─ libs/         ← ③에서 생성 (이번에는 만들지 않음)
├─ infra/        ← services/api/{docker-compose.yml, docker-compose.dev.yml, nginx/, letsencrypt/, .env.example}
├─ supabase/     ← 위치 유지
├─ docs/, .github/, .husky/
├─ package.json            (워크스페이스 루트, private)
├─ pnpm-workspace.yaml     (신규)
├─ pnpm-lock.yaml          (통합)
└─ .dockerignore           (신규)
```

결정 근거:

- `apps/` + `libs/`: 서버 전용 공용 코드가 대부분이라 NestJS 개발자에게 익숙한 `libs/`를 쓴다. 단, Nest monorepo mode의 tsconfig path alias(`@app/*`)가 아니라 pnpm workspace 패키지(`workspace:*`)로 연결한다.
- `supabase/`는 루트 유지: Supabase CLI의 기본 규약이고, `db-migrate.yml`을 수정할 필요가 없다.
- `infra/`: api와 batch를 함께 띄우는 서버 배포 설정이라 특정 앱에 속하지 않는다.

### 3.1 workspace 설정

`pnpm-workspace.yaml`:

```yaml
packages:
  - 'apps/*'
  - 'libs/*'
```

- `libs/*` 폴더가 없어도 pnpm은 오류 없이 넘어간다. 미리 선언해 ③에서 설정 변경이 필요 없게 한다.
- 기존 `admin/pnpm-workspace.yaml`은 삭제한다. 이 파일의 `onlyBuiltDependencies`, `allowBuilds`는 **옮기지 않는다.** pnpm 9.9.0에서는 `pnpm-workspace.yaml`의 `packages` 외 설정이 적용되지 않으며, 빌드 스크립트 허용 목록을 두면 오히려 다른 패키지(argon2 등)의 빌드가 막힐 수 있다. pnpm 9에서 postinstall은 기본 실행되므로 별도 설정이 필요 없다. (구현 시 설치 후 esbuild, argon2가 정상 동작하는지로 확인)
- pnpm 버전은 루트 `package.json`의 `packageManager: pnpm@9.9.0` 하나로 관리한다. 각 앱 `package.json`의 `packageManager`는 제거한다.

### 3.2 패키지 이름

| 현재 | 변경 |
| --- | --- |
| `connectgnu-node` (api) | `@connectgnu/api` |
| `batch` | `@connectgnu/batch` |
| `admin` | `@connectgnu/admin` |

### 3.3 루트 스크립트

- `test`: `pnpm -r --workspace-concurrency=1 test` (병렬이면 admin 테스트가 CPU 경합으로 실패)
- `test:api`, `test:batch`, `test:admin`: 각각 `pnpm --filter @connectgnu/<앱> test`
- `db:start`, `db:stop`, `db:pull`, `db:push`, `db:migration`, `db:reset`: api의 `package.json`에서 루트로 이동. `supabase` CLI devDependency도 루트로 이동한다. (DB는 api 전용이 아님)
- 기존 `test:mobile`은 이미 제거된 상태이므로 유지하지 않는다.

## 4. Docker

### 4.1 원칙

락 파일이 루트로 올라가므로 Docker build context를 **저장소 루트**로 바꾼다. Dockerfile은 각 앱 폴더에 두고(`-f apps/<앱>/Dockerfile`) 이미지에는 해당 앱의 prod 의존성과 빌드 결과만 담는다. 이미지 이름과 태그 규칙은 바꾸지 않는다.

### 4.2 Dockerfile 구조 (api 기준)

```dockerfile
FROM node:24.22.1-slim AS base
# (기존과 동일: PNPM_HOME, curl 설치, corepack enable, WORKDIR /app)

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter @connectgnu/api...
COPY apps/api apps/api
RUN pnpm --filter @connectgnu/api build
RUN pnpm --filter @connectgnu/api deploy --prod /out

FROM base AS prod
ENV NODE_ENV=production
COPY --from=build /out/node_modules /app/node_modules
COPY --from=build /app/apps/api/dist /app/dist
CMD ["node", "dist/main"]
```

- 매니페스트(`package.json`, 락 파일)를 소스보다 먼저 복사해서, 소스만 바뀌면 의존성 레이어 캐시를 재사용한다.
- 런타임 이미지의 모습(`/app/node_modules`, `/app/dist`, `CMD`)은 현재와 같다.
- **`dist`는 `pnpm deploy` 결과에서 가져오지 않고 빌드 결과에서 직접 복사한다.** 각 앱의 `.gitignore`가 `/dist`를 제외해서 `pnpm deploy`의 패키징 규칙상 `dist`가 빠질 수 있기 때문이다. `pnpm deploy`는 prod `node_modules`를 추리는 용도로만 쓴다.
- batch도 같은 구조로 `apps/batch`와 `@connectgnu/batch`를 사용한다.
- api의 기존 `dev` 스테이지(개발용 컨테이너)는 유지하되 루트 context 기준으로 수정한다. (4.4 참고)

### 4.3 `.dockerignore`

루트에 하나를 둔다. 기존 앱별 `.dockerignore`는 삭제한다.

- 제외: `.git`, `**/node_modules`, `**/dist`, `**/coverage`, `**/.env*`(`.env.example` 포함), `**/*.log`, `docs`, `supabase`, `infra`, `apps/admin`
- `apps/admin`은 서버 이미지에 필요 없으므로 **소스는** context에서 뺀다. (admin은 Docker 이미지가 아니라 빌드 결과를 scp로 배포) 다만 락 파일이 모든 workspace를 기록하므로 `apps/admin/package.json`은 남기고, Dockerfile이 세 앱의 `package.json`을 모두 복사한 뒤 `--filter`로 설치한다.

### 4.4 개발용 compose

`infra/docker-compose.dev.yml`:

- `app`: `build.context: ..`, `dockerfile: apps/api/Dockerfile`, `target: dev`. 소스 볼륨은 저장소 전체가 아니라 `../apps/api/src`만 컨테이너의 `/app/apps/api/src`에 마운트하는 방향으로 한다.
- `batch`: `build.context: ..`, `dockerfile: apps/batch/Dockerfile`, `target: prod`.
- `env_file`은 `infra/` 기준 상대 경로를 따른다. 로컬의 `.env`, `.env.local`은 추적되지 않는 파일이므로 개발자가 `infra/`로 직접 옮겨야 한다. (README에 명시)
- 개발용 compose는 운영에 영향이 없는 부분이라, 구현 시 실제로 기동해 보고 마운트 방식이 맞지 않으면 최소한으로 조정한다.

## 5. CI/CD

### 5.1 공통 원칙

- **job 이름과 workflow 이름은 바꾸지 않는다.**
- `paths` 필터에는 해당 앱 경로 외에 `pnpm-lock.yaml`, `pnpm-workspace.yaml`, 루트 `package.json`을 추가한다. 루트 락 파일 변경은 세 앱 모두에 영향을 주기 때문이다. 결과적으로 어느 앱의 의존성이 바뀌어도 세 앱의 CD가 모두 실행될 수 있다. DB 마이그레이션은 기존 `concurrency: db-migrate` 그룹이 직렬화한다.
- `pnpm/action-setup`의 `package_json_file`은 루트 `package.json`을 가리킨다.
- `actions/setup-node`의 `cache-dependency-path`는 루트 `pnpm-lock.yaml`을 가리킨다.
- 설치는 루트에서 `pnpm install --frozen-lockfile --filter @connectgnu/<앱>...`로 하고, 이후 명령은 `pnpm --filter`로 실행한다. (`working-directory` 대신)

### 5.2 workflow별 변경

| 파일 | 변경 |
| --- | --- |
| `api-ci.yml` | `paths`를 `apps/api/**`, 루트 workspace 파일, 자기 자신으로 변경. lint, knip, test, build를 `--filter @connectgnu/api`로 실행. **Docker 빌드 검증 단계 추가** (push 없음) |
| `batch-ci.yml` | 위와 동일하게 batch 기준으로 변경. Docker 빌드 검증 단계 추가 |
| `admin-ci.yml` | `paths`를 `apps/admin/**` 등으로 변경. 명령은 `--filter @connectgnu/admin` |
| `api-cd.yml` | `paths` 갱신. `build-push-action`의 `context: .`, `file: apps/api/Dockerfile`. scp `source: infra/docker-compose.yml,infra/nginx/prod.conf`, `strip_components: 1` |
| `batch-cd.yml` | `paths` 갱신. `context: .`, `file: apps/batch/Dockerfile`. scp `source: infra/docker-compose.yml`, `strip_components: 1` |
| `admin-cd.yml` | `paths` 갱신. 빌드는 `--filter @connectgnu/admin`. scp `source: apps/admin/dist/*`, `apps/admin/scripts/activate-release.sh`, `strip_components: 3` |
| `db-migrate.yml` | **변경 없음** |

### 5.3 서버 파일 위치 보존

서버의 `/opt/connectgnu/api`에 도착하는 파일은 이동 전후가 같아야 한다.

| 파일 | 이전 소스 (strip 2) | 새 소스 | 서버 위치 |
| --- | --- | --- | --- |
| compose | `services/api/docker-compose.yml` | `infra/docker-compose.yml` (strip 1) | `docker-compose.yml` |
| nginx | `services/api/nginx/prod.conf` | `infra/nginx/prod.conf` (strip 1) | `nginx/prod.conf` |
| admin 빌드 | `admin/dist/*` (strip 2) | `apps/admin/dist/*` (strip 3) | `releases/<sha>/*` |
| admin 스크립트 | `admin/scripts/activate-release.sh` (strip 2) | `apps/admin/scripts/activate-release.sh` (strip 3) | `activate-release.sh` |

### 5.4 Docker 빌드 검증 단계 (신규)

api, batch CI에 `docker/build-push-action`을 `push: false`로 추가해, 머지 전에 Dockerfile과 경로가 맞는지 확인한다. CD는 `main` 푸시에서만 실행되므로 이 단계가 사전 검증 수단이다. 플랫폼은 CI 속도를 위해 runner 기본(amd64)으로 하고, 운영용 `linux/arm64` 빌드는 CD에서만 한다.

## 6. 작업 순서와 PR 구성

브랜치: `dev`에서 `chore/pnpm-workspace`를 분기한다. 하나의 PR로 올리되 커밋을 둘로 나눈다.

1. **이동 커밋**: `git mv`로 폴더만 옮긴다. 파일 내용은 수정하지 않는다. (리네임 추적이 유지되어 리뷰가 쉬움)
2. **설정 커밋**: workspace, 패키지 이름, Dockerfile, workflow, 문서를 수정하고 락 파일을 재생성한다.

## 7. 검증

머지 전 로컬에서 모두 확인한다.

1. `pnpm install --frozen-lockfile`이 통과하고, 락 파일이 루트 하나만 있다.
2. 각 앱에서 `lint`, `knip`(api, batch), `test`, `build`가 통과한다. 이동 전 `dev` 기준의 테스트 통과 수와 비교한다.
3. **락 파일 통합으로 transitive 의존성 버전이 바뀔 수 있으므로**, 이동 전후의 주요 패키지(`@nestjs/*`, `typeorm`, `pg` 등) 해석 버전을 비교한다. 의도하지 않은 변화가 있으면 보고한다.
4. api, batch 이미지를 `docker build -f apps/<앱>/Dockerfile .`로 빌드하고, 이미지 내용(`/app/dist`, `/app/node_modules`, 다른 앱 파일 미포함)과 크기를 이동 전 이미지와 비교한다.
5. api 컨테이너를 기동해 `/api/health` 응답을 확인한다. batch 컨테이너는 기동 후 재시작 없이 `running`을 유지하는지 확인한다.
6. admin의 `pnpm build`가 통과하고 `dist`가 생성된다.
7. 5.3 표의 서버 도착 경로를 변경 전후로 계산해 일치함을 확인한다.
8. 이동 후 `.husky/pre-commit`이 동작하는지 확인한다. (이미 깨져 있다면 별도로 보고)

머지 후:

- 첫 `main` 배포는 api, batch, admin의 CD 실행 결과와 서버 상태를 직접 확인한다.

## 8. 롤백

- 코드 롤백: PR 머지 커밋을 revert한다.
- 이미지 롤백: CD가 `${github.sha}` 태그로도 이미지를 올리므로, 문제가 생기면 서버에서 직전 SHA 태그로 되돌린다.
- 서버 파일은 이 작업으로 구조가 바뀌지 않으므로 서버 쪽 복구 작업은 없다.

## 9. 위험과 대응

| 위험 | 대응 |
| --- | --- |
| 경로 하나를 놓쳐 CI 또는 CD가 깨짐 | 5.2, 5.3 표를 체크리스트로 사용. Docker 빌드 검증 단계와 로컬 검증으로 사전 확인 |
| 락 파일 통합으로 의존성 버전이 의도치 않게 변경 | 검증 3번에서 해석 버전을 비교 |
| `pnpm deploy`에서 `dist` 누락 | `dist`를 deploy 결과가 아니라 빌드 결과에서 복사 (4.2) |
| 브랜치 보호 규칙의 필수 체크가 이름 변경으로 어긋남 | job 이름과 workflow 이름 유지 |
| 한 앱의 의존성 변경이 세 앱의 CD를 트리거 | 감수한다. 기능상 문제 없고, 마이그레이션은 이미 직렬화됨 |
| 추적되지 않는 `.env`, `.env.local`의 위치 | README에 `infra/`로 옮기도록 명시. 로컬 `apps/api`가 `.env`를 cwd에서 읽는지는 구현 시 확인 |

## 10. 후속 스펙에 넘기는 정보

이번 작업의 범위는 아니지만, 조사 과정에서 확인한 사실을 기록한다.

- **② Nest 통일**: api는 NestJS 9, batch는 11이다. workspace 안에서 pnpm catalog로 버전을 한 곳에서 관리하는 방식을 검토한다. api를 올릴 때 Express 5 전환, `@nestjs/swagger`, `typeorm`, `cache-manager` 영향을 확인해야 한다.
- **③ 구조 변경**: 공용 후보는 logger, TypeORM 엔티티와 DB 모듈, 스크랩 실행 타입(admin 포함 세 앱에서 중복 정의), tsconfig, eslint, prettier다. 엔티티 7개는 api와 batch에 모두 있으나 **하나도 동일하지 않으며**(관계 정의, `Date`와 `string` 타입, 컬럼 차이), 통합 시 동작에 영향이 있을 수 있어 별도 검증이 필요하다. batch의 `.prettierrc`는 루트와 설정이 달라서 통일 시 재포맷 diff가 생긴다.

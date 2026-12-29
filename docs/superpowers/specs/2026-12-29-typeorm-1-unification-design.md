# typeorm 1.1.4 버전 통일 설계

작성일: 2026-12-29
상태: 설계 확정 (구현 계획 작성 전)
선행 작업: pnpm workspace 전환(#121), Nest 11 및 jest 통일(#124), 모두 병합 완료
후속 작업: apps/ 내부 DDD 정리와 `libs/` 추출 (③단계)

## 1. 배경과 목표

#124에서 Nest를 11로 통일했지만, api의 typeorm은 의도적으로 0.3.x에 남겨 두었다. 두 앱의 DB 계층 버전이 다르면 ③단계에서 엔티티를 `libs/`로 합칠 수 없다(같은 엔티티가 두 typeorm 메이저에서 동작해야 하고, 데코레이터 등 일부 동작이 다르다).

**목표**
- api의 typeorm을 0.3.28에서 1.1.4로, batch를 1.0.0에서 1.1.4로 올려 두 앱이 같은 버전을 쓴다.
- 함께 어긋나 있는 `pg`, `ts-node` 버전도 통일한다.
- 세 패키지를 pnpm catalog에 넣어 이후 어긋나지 않게 한다.
- 업그레이드 전후로 DB 동작(특히 `timestamptz`)이 달라지지 않았음을 실제 DB로 확인한다.

**성공 기준**
1. api, batch의 lint, knip, test, build가 모두 통과하고 테스트 수가 기준선과 같다.
2. 실제 Docker 이미지로 api와 batch가 기동하고, api의 `/api/health`가 200이며 DB 상태가 `up`이다.
3. 3절의 DB 전후 비교에서 의도하지 않은 차이가 없다. 차이가 있으면 원인을 분류하고 보정하거나 사용자에게 알린다.
4. CI의 모든 체크(Docker Build Check 포함)가 통과한다.

## 2. 범위

### 포함
- `typeorm` ^1.1.4, `pg` ^8.21.0, `ts-node` ^10.9.2를 catalog에 추가하고 두 앱이 참조
- 호환성 확인 결과에 따른 api 코드의 최소 수정(필요한 경우만)
- 일회성 로컬 DB 검증

### 제외 (별도 작업)
| 항목 | 이유 |
| --- | --- |
| Nest 12 | 연쇄 상향이 필요하다(Sentry 11, nest-winston 2 등). |
| eslint 9, prettier 3 | ③단계에서 공용 설정과 함께 정리한다. |
| `@nestjs/typeorm` 11.0.3 | 현재 11.0.1이 typeorm 1.x를 지원한다. 필요가 생기면 올린다. |
| 통합 테스트의 저장소 커밋 | 사용자 결정으로 일회성 검증만 한다. CI에서 실제 Postgres를 쓰려면 `.github` 변경이 필요하다. |
| 구조 정리(③) | 이 작업 이후에 진행한다. |

## 3. 현재 상태 (pnpm-lock.yaml 실제 해석 버전)

| | api | batch |
| --- | --- | --- |
| typeorm | 0.3.28 (`^0.3.20`) | 1.0.0 (`^1.0.0`) |
| pg | 8.20.0 (`^8.12.0`) | 8.21.0 (`^8.21.0`) |
| ts-node | 10.9.2 (`^10.0.0`) | 10.9.2 (`^10.9.2`) |
| `@nestjs/typeorm` | 11.0.1 | 11.0.1 |

## 4. 호환 분석 (공식 업그레이드 가이드와 릴리스 노트 기준)

출처: typeorm 저장소의 `1.0` 업그레이드 가이드(0.3에서 1.0), 1.0.0과 1.1.0 릴리스 노트, 레지스트리의 peer 범위.

| 항목 | 내용 | 이 저장소 영향 |
| --- | --- | --- |
| Node 요구사항 | `^20.19.0 \|\| ^22.13.0 \|\| >=24.11.0` | 운영과 CI는 Node 24, 로컬은 22.20이라 충족 |
| `@nestjs/typeorm` | 11.0.0은 1.x에서 기동 시 크래시, 11.0.1 이상은 `typeorm ^0.3 \|\| ^1.0.0-dev` 지원 | 설치된 11.0.1 사용 가능 |
| 제거된 API(`findByIds`, `findOneById`, `exist`, `Connection`, 전역 `getRepository`, `onConflict`, `join`, 문자열 `relations`와 `select`, `@EntityRepository` 등) | 제거됨 | api 코드에서 검색한 결과 **사용 0건** |
| where의 null, undefined | 1.x는 에러를 던진다(0.3은 조건을 무시). 1.1.0부터 쓰기 경로(update, delete 등)와 빈 where 거부도 강화됨 | api는 where를 값이 있을 때만 구성하고, 세션 토큰은 문자열 검증 후 사용. batch의 쓰기 호출은 숫자 파라미터. 영향 가능성 낮음 |
| `nullable: false` 관계의 INNER JOIN | 기본이 LEFT에서 INNER로 바뀜 | api 엔티티에 `nullable: false` 관계 없음 |
| `timestamptz` 저장과 조회 수정 | PostgreSQL `timestamptz`의 영속화와 하이드레이션 방식이 수정됨 | api에 `timestamptz` 컬럼 8개(어드민 세션 만료, 로그인 잠금 등). **실제 DB로 검증 필요** |
| 쿼리 캐시 해시 변경 | 캐시 항목이 무효화됨 | typeorm 쿼리 캐시를 쓰지 않아 무관 |
| 명명 전략(NamingStrategy)과 해싱 | 특수문자가 들어간 테이블, 컬럼 이름의 처리 방식이 바뀌어, 변화를 피하려는 사용자를 위해 `@typeorm/legacy-naming-strategies`를 제공함 | **api 엔티티 `@Entity('kakao-user')`의 테이블 이름에 하이픈이 있다.** 다른 엔티티 12개는 `[a-z0-9_]`만 쓴다. 스키마를 자동 변경하지 않으므로(`synchronize: false`) 영향은 쿼리 생성 쪽으로 한정될 것으로 보이나, 5.3의 검증 항목에 포함해 확인한다. 값이 달라지면 legacy 명명 전략 적용을 검토한다. |
| `synchronize` | 두 앱 모두 `false` | 스키마가 자동으로 바뀌지 않는다. 스키마는 Supabase 마이그레이션이 관리 |

## 5. 설계

### 5.1 버전 관리
`pnpm-workspace.yaml`의 `catalog:`에 다음을 추가하고, 두 앱의 `package.json`은 `"catalog:"`로 참조한다.

| 패키지 | catalog 값 | 근거 |
| --- | --- | --- |
| `typeorm` | `^1.1.4` | npm `latest` 태그. 1.1.x의 현재 안정판 |
| `pg` | `^8.21.0` | batch가 쓰는 범위. typeorm 1.x의 peer `pg ^8.5.1` 충족 |
| `ts-node` | `^10.9.2` | batch가 쓰는 범위. 두 앱 모두 이미 10.9.2로 해석됨 |

`@nestjs/typeorm`은 이미 catalog에 있고 `^11.0.1`이므로 변경하지 않는다.

### 5.2 작업 순서
커밋을 단계별로 나눠, 문제가 생기면 해당 단계만 되돌린다.

1. **기준선 수집**(저장소 변경 없음): 두 앱의 lint, knip, test, build와 테스트 수, 이미지 파일 목록, 그리고 5.3의 DB 기준값을 업그레이드 전 상태에서 저장한다.
2. **typeorm, pg, ts-node 통일**: catalog 추가와 참조 전환, 설치, lockfile 재생성.
3. **컴파일과 테스트 확인**: 오류가 나면 최소 수정한다. 제거된 API 사용은 없으므로 수정이 없을 것으로 예상한다.
4. **DB 전후 비교와 Docker 기동 확인**: 5.3대로 같은 검증을 업그레이드 후에 실행해 결과를 비교하고, 운영 이미지로 api와 batch를 기동한다.

### 5.3 일회성 DB 검증 (저장소에 커밋하지 않음)
스크래치 폴더에 검증 스크립트와 결과를 둔다.

- 임시 Postgres(16)를 띄우고 `supabase/migrations`를 **순서대로 전부** 적용해 실제 스키마를 만든다. 로컬에서 일부 마이그레이션이 실패하면(예: Supabase 전용 확장, 과거에 있었던 CLI 설정 문제) 검증에 필요한 테이블만 적용하고 적용 범위를 기록한다.
- 같은 스크립트를 업그레이드 전(0.3.28)과 후(1.1.4)에 각각 실행하고, 출력을 JSON으로 저장해 비교한다. 스크립트는 api의 엔티티와 repository를 `DataSource`로 직접 사용한다.
- 검증 항목
  1. `timestamptz` 왕복: 어드민 세션 `expiresAt`, 사용자 `lockedUntil`, 스크랩 실행 `startedAt`과 `finishedAt`을 저장한 뒤 조회해 값(epoch ms)이 같은지 확인한다. DB 세션 타임존을 UTC와 `Asia/Seoul`로 바꿔 각각 확인한다.
  2. 타임존 없는 `timestamp` 컬럼 왕복: `shuttle_timetable.updated_at`
  3. 대표 조회의 결과 형태: 식당, 단과대, 학과, 공지 카테고리, 캠퍼스의 `findOneBy`와 `find`
  4. 어드민 세션 흐름: 저장, 조회, 만료 갱신(`update`), 삭제
  5. QueryBuilder 조회: 스크랩 실행 목록, 학사 일정(`academic_calendar`)
  6. 하이픈이 든 테이블 `kakao-user`: 사용자 `save`, `findOneBy`, 그리고 `upsert`로 이어지는 조회와 저장이 전후로 같은 SQL과 결과를 내는지 확인한다(생성되는 SQL은 typeorm의 `logging: ['query']`로 저장해 비교한다).
- 차이를 발견하면 (a) 표기만 다른 차이, (b) 값이 달라지는 차이로 분류한다. (b)는 컬럼 설정, 변환 로직, 명명 전략 중 가장 작은 보정을 택하고 사용자에게 알린다.

### 5.4 빌드와 배포
- `apps/api/Dockerfile`, `apps/batch/Dockerfile`은 변경하지 않는다.
- CI 워크플로(`.github/`)는 수정하지 않는다. 필요해지면 중단하고 사용자에게 알린다.
- 롤백은 `${github.sha}` 이미지 태그로 한다. DB 스키마를 바꾸지 않으므로 코드 롤백만으로 복구된다.

## 6. 검증 계획

**기준선(변경 전, dev 기준)**
- api, batch의 lint, knip, test, build 결과와 테스트 수
- 5.3의 DB 검증 결과(JSON)
- Docker 이미지 파일 목록과 크기, 두 앱의 기동 확인

**변경 후**
- 각 단계마다 해당 앱의 테스트
- 최종: 두 앱의 lint, knip, test, build와 루트 `pnpm test`
- 5.3의 DB 검증 결과 비교
- 임시 Postgres에 연결한 실제 Docker 이미지에서 api의 `/api/health` 200, batch의 기동 유지(restarts=0)
- 이미지의 `dist`, `node_modules` 목록 비교
- PR의 모든 CI 체크 통과

## 7. 위험과 롤백
- 단계별 커밋이라 문제 구간만 되돌릴 수 있다.
- 가장 큰 위험은 `timestamptz` 변환 차이로, 5.3의 전후 비교로 잡는다. 어드민 세션 만료 시각이 틀어지면 로그인 유지 시간이 달라질 수 있다.
- 운영 반영 후 문제가 생기면 이전 이미지 태그로 롤백한다.
- 일회성 검증이므로 이후 typeorm 변경은 자동으로 검증되지 않는다. 필요하면 통합 테스트와 CI의 Postgres 서비스를 별도 작업으로 추가한다.

## 8. 후속 작업
- ③단계: apps/ 내부 DDD 정리, `libs/` 추출(공용 엔티티, 로거)
- Nest 12 상향
- eslint 9, prettier 3 통일(③단계에서 공용 설정과 함께)
- 통합 테스트와 CI의 Postgres 서비스(사용자 결정 시)

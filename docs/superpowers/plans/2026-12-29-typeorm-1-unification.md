# typeorm 1.1.4 버전 통일 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** api(typeorm 0.3.28)와 batch(1.0.0)를 typeorm 1.1.4로 통일하고, `pg`, `ts-node`와 함께 pnpm catalog로 관리하며, 업그레이드 전후의 DB 동작이 같음을 실제 Postgres로 확인한다.

**Architecture:** 한 브랜치(`chore/typeorm-1-unification`)에서 커밋을 단계별로 나눈다. 일회성 검증 스크립트(저장소에 커밋하지 않음)를 업그레이드 전 상태에서 먼저 실행해 기준 결과를 저장하고, 버전 통일 후 같은 스크립트를 다시 실행해 전후를 비교한다. 코드 변경은 비교 결과와 컴파일 오류가 요구할 때만 최소로 한다.

**Tech Stack:** pnpm 9.9.0 workspace + catalog, typeorm 1.1.4, pg 8.21, NestJS 11, Docker(node:24.22.1-slim), PostgreSQL 16(임시 컨테이너)

**Spec:** `docs/superpowers/specs/2026-12-29-typeorm-1-unification-design.md`

## Global Constraints

- 브랜치: `chore/typeorm-1-unification` (dev 기준, 스펙 커밋 `f4b78f6` 포함). push와 PR 생성은 계획 범위 밖이며 마지막에 사용자에게 확인한다.
- 목표 버전(catalog): `typeorm: ^1.1.4`, `pg: ^8.21.0`, `ts-node: ^10.9.2`. `@nestjs/typeorm`은 `^11.0.1` 유지(11.0.1 이상만 typeorm 1.x에서 동작).
- 변경 금지: Nest 계열, eslint, prettier, jest, `.github/` 아래 모든 파일, `supabase/`, `Dockerfile`
- 기준선: api 테스트 167개, batch 87개, admin 126개. 수치가 다르면 Task 1에서 측정한 값이 기준이다.
- `synchronize: false`를 유지한다. 스키마를 바꾸는 코드를 만들지 않는다.
- 사용자 로컬 파일(`infra/.env.local`, 루트 `.env`)은 읽거나 수정하지 않는다.
- 임시 산출물은 `SCRATCH=/private/tmp/claude-501/s/654656308385/scratchpad/typeorm`에 둔다. 저장소에 커밋하지 않는다.
- Docker 데몬이 꺼져 있으면 **사용자에게 켜 달라고 요청하고 중단한다.** 이 세션에서 Docker Desktop을 재시작하지 않는다(재시작은 사용자의 기존 컨테이너와 이미지를 지운 전력이 있다).
- 내가 만든 Docker 리소스는 이름 접두사 `typeorm-`로 통일하고, 마지막에 내가 만든 것만 지운다.
- 커밋 메시지 끝에 `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`를 붙인다. 커밋 메시지는 기존 이모지 규칙(⬆️ deps, 🔧 chore, ✅ test, 🐛 fix)을 따른다.

## Review Focus

스펙이 암시하지만 기존 단위 테스트가 잡지 못하는 위험이다. 각 항목의 검증은 `verify-db.js`(Task 1)에 포함돼 있고 Task 3에서 전후를 비교한다.

1. **`timestamptz` 저장과 조회**: 어드민 세션 `expiresAt`, 로그인 잠금 `lockedUntil`이 프로세스 타임존과 DB 세션 타임존 조합(UTC/UTC, Asia/Seoul/Asia/Seoul, UTC/Asia/Seoul)에서 전후로 같은 값으로 저장되고 조회되는지. 틀어지면 로그인 유지 시간이 달라진다.
2. **`date` 컬럼과 Date 파라미터**: 식단 `date`(`@Column() date: Date`로 선언됐지만 DB는 `date`)와 학사 일정 `start_date`, `end_date`가 같은 형태(Date 객체, 같은 날짜)로 조회되고, `Date`를 where 조건과 QueryBuilder 파라미터로 줄 때 같은 행이 나오는지(타임존별).
3. **QueryBuilder `update ... returning`**: `incrementFailedLogins`가 `result.raw[0].failed_login_count`로 값을 읽는데, 1.x에서 `raw`의 형태가 달라지면 로그인 실패 횟수 제한이 깨진다.
4. **하이픈 테이블 `kakao-user`**: 명명 전략 변경이 생성 SQL이나 저장, 조회 결과에 영향을 주는지.
5. **고유 제약 위반 오류 형태**: `ScrapeRunRepository.createPending`이 `QueryFailedError`의 `driverError.code === '23505'`로 중복 실행을 판별해 `null`을 돌려주는데, 오류 형태가 달라지면 수동 실행 락이 깨진다. 추가로 eager 관계(`admin_session`의 `adminUser`)와 `jsonb` 컬럼도 함께 확인한다.

---

### Task 1: 기준선 수집과 검증 하네스 (저장소 변경 없음)

**Files:**
- Create (scratch only): `$SCRATCH/apply-migrations.sh`, `$SCRATCH/verify-db.js`, `$SCRATCH/run-verify.sh`, `$SCRATCH/compare.sh`, `$SCRATCH/baseline/*`, `$SCRATCH/results/*`
- 저장소 파일은 수정하지 않는다.

**Interfaces:**
- Produces: `$SCRATCH/run-verify.sh <label>` → `$SCRATCH/results/<label>.<procTZ>.<dbTZ>.{results,sql}.json` (3개 타임존 조합 × 2개 파일), `$SCRATCH/compare.sh` (before와 after 비교), `$SCRATCH/baseline/image-{api,batch}.before.txt`, `$SCRATCH/baseline/{api,batch}-*.log`

- [ ] **Step 1: 환경 확인**

Run: `cd /Users/dongho/Desktop/Github/Server-Node && git branch --show-current && git status --porcelain | head -3 && docker info --format '{{.ServerVersion}}' && mkdir -p /private/tmp/claude-501/s/654656308385/scratchpad/typeorm/{baseline,results}`
Expected: `chore/typeorm-1-unification`, 변경 없음, Docker 버전 출력. Docker가 꺼져 있으면 중단하고 사용자에게 알린다.

- [ ] **Step 2: 설치와 기준 검사**

Run:
```bash
cd /Users/dongho/Desktop/Github/Server-Node && B=/private/tmp/claude-501/s/654656308385/scratchpad/typeorm/baseline
pnpm install --frozen-lockfile --config.confirmModulesPurge=false 2>&1 | tail -2
for app in api batch; do for t in lint:check knip test build; do pnpm --filter @connectgnu/$app $t > $B/$app-${t//:/_}.log 2>&1; echo "$app $t exit=$?"; done; done
grep -hE "^Tests:" $B/api-test.log $B/batch-test.log
```
Expected: 8개 모두 `exit=0`, `Tests: 167 passed, 167 total`(api), `Tests: 87 passed, 87 total`(batch).

- [ ] **Step 3: 임시 Postgres 기동과 마이그레이션 적용 스크립트**

`$SCRATCH/apply-migrations.sh`:
```bash
#!/bin/bash
# 임시 Postgres(typeorm-db, 포트 54397)를 만들고 supabase/migrations를 순서대로 적용한다.
# Supabase 전용 확장(pgsodium 등)과 역할(anon 등) 관련 문장은 실패해도 계속 진행한다.
set -uo pipefail
docker rm -f typeorm-db >/dev/null 2>&1
docker run -d --name typeorm-db -e POSTGRES_PASSWORD=pw -e POSTGRES_DB=app -p 54397:5432 postgres:16-alpine >/dev/null
for i in $(seq 1 40); do docker exec typeorm-db pg_isready -U postgres >/dev/null 2>&1 && break; sleep 1; done
sleep 2
cd /Users/dongho/Desktop/Github/Server-Node/supabase/migrations
for f in *.sql; do
  errs=$(docker exec -i typeorm-db psql -U postgres -d app -v ON_ERROR_STOP=0 < "$f" 2>&1 | grep -c "ERROR")
  echo "$f: errors=$errs"
done
echo "--- public tables:"
docker exec typeorm-db psql -U postgres -d app -At -c "select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE' order by 1"
```

Run: `chmod +x /private/tmp/claude-501/s/654656308385/scratchpad/typeorm/apply-migrations.sh && /private/tmp/claude-501/s/654656308385/scratchpad/typeorm/apply-migrations.sh`
Expected: 각 파일의 `errors=N`(첫 `remote_schema`는 Supabase 확장 때문에 오류가 있을 수 있다)과 public 테이블 목록에 다음 **13개가 모두** 있다: `academic_calendar`, `admin_session`, `admin_user`, `cafeteria`, `cafeteria_diet`, `campus`, `college`, `department`, `kakao-user`, `notice`, `notice_category`, `scrape_run`, `shuttle_timetable`. 하나라도 없으면 해당 테이블을 만드는 문장의 오류를 읽고 해결한다. 해결할 수 없으면 중단하고 사용자에게 알린다.

- [ ] **Step 4: 검증 스크립트 `verify-db.js` 작성**

`$SCRATCH/verify-db.js` (사용법: `TZ=<프로세스 타임존> node verify-db.js <label> <dbPort> <dbTz>`):
```js
'use strict';
const path = require('path');
const fs = require('fs');
const { createRequire } = require('module');

const API = '/Users/dongho/Desktop/Github/Server-Node/apps/api';
const OUT = '/private/tmp/claude-501/s/654656308385/scratchpad/typeorm/results';
const apiRequire = createRequire(path.join(API, 'package.json'));
apiRequire('reflect-metadata');
const { DataSource } = apiRequire('typeorm');
const dist = p => apiRequire(path.join(API, 'dist', p));

const [label, dbPort, dbTz] = process.argv.slice(2);
const procTz = process.env.TZ || 'unset';

const queries = [];
let capture = false;
const logger = {
  logQuery: (q, p) => { if (capture) queries.push({ q: q.replace(/\s+/g, ' ').trim(), p: JSON.stringify(p ?? []) }); },
  logQueryError() {}, logQuerySlow() {}, logSchemaBuild() {}, logMigration() {}, log() {},
};

// Date는 ISO로, 나머지는 그대로 직렬화한다. date 컬럼이 문자열로 오는지 Date로 오는지도 구분된다.
function ser(v) {
  if (v instanceof Date) return { __date: v.toISOString() };
  if (Array.isArray(v)) return v.map(ser);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, ser(x)]));
  return v;
}

async function main() {
  const ds = new DataSource({
    type: 'postgres', host: '127.0.0.1', port: Number(dbPort),
    username: 'postgres', password: 'pw', database: 'app',
    synchronize: false,
    entities: [path.join(API, 'dist/**/*.entity.js')], // 운영(database.module.ts)과 같은 글롭 방식
    logging: ['query'], logger,
    extra: { options: `-c TimeZone=${dbTz}` },
  });
  await ds.initialize();
  const repoOf = table => ds.getRepository(ds.entityMetadatas.find(m => m.tableName === table).target);

  const { AdminUserRepository } = dist('api/admin/auth/infrastructure/admin-user.repository.js');
  const { AdminSessionRepository } = dist('api/admin/auth/infrastructure/admin-session.repository.js');
  const { ScrapeRunRepository } = dist('api/admin/scrape-runs/infrastructure/scrape-run.repository.js');
  const { UsersRepository } = dist('api/public/users/infrastructure/users.repository.js');
  const { CafeteriaDietsRepository } = dist('api/public/cafeterias/infrastructure/cafeteria-diets.repository.js');
  const { AcademicCalendarsRepository } = dist('api/public/schedules/infrastructure/academic-calendars.repository.js');

  // ---- 고정 테스트 데이터 (원시 SQL, typeorm과 무관) ----
  await ds.query(`TRUNCATE admin_session, admin_user, scrape_run, shuttle_timetable, "kakao-user", cafeteria_diet, cafeteria, notice, notice_category, academic_calendar, department, college, campus RESTART IDENTITY CASCADE`);
  await ds.query(`INSERT INTO campus (id, campus_name_ko) VALUES (1, '가좌캠퍼스')`);
  await ds.query(`INSERT INTO college (id, college_ko, college_en, campus_id) VALUES (1, '공과대학', 'Engineering', 1)`);
  await ds.query(`INSERT INTO department (id, college_id, department_ko, department_en) VALUES (1, 1, '컴퓨터공학과', 'CS'), (2, 1, '기계공학과', 'ME')`);
  await ds.query(`INSERT INTO cafeteria (id, cafeteria_name_ko, campus_id, mi, rest_seq, type, last_date) VALUES (1, '학생식당', 1, 10, 1, 'A', '2026-03-02')`);
  await ds.query(`INSERT INTO cafeteria_diet (date, day, time, dish_category, dish_type, dish_name, cafeteria_id) VALUES ('2026-03-02', '월', 'LUNCH', '한식', '메인', '김치찌개', 1), ('2026-03-03', '화', 'LUNCH', '한식', '메인', '된장찌개', 1)`);
  await ds.query(`INSERT INTO academic_calendar (calendar_type, end_date, start_date, content) VALUES (1, '2030-03-31', '2030-03-02', '개강'), (1, '2030-04-20', '2030-04-15', '중간고사'), (1, '2030-12-31', '2030-01-01', '연간일정'), (2, '2030-03-10', '2030-03-05', '대학원')`);

  capture = true; // 여기서부터의 SQL만 비교 대상
  const R = {};

  // 1) admin_user: timestamptz 왕복 (저장된 실제 값은 DB에서 epoch ms로 직접 읽는다)
  const userRepo = repoOf('admin_user');
  const saved = await userRepo.save(userRepo.create({
    email: 'a@x.com', passwordHash: 'h',
    createdAt: new Date('2026-01-15T03:04:05.678Z'), lockedUntil: new Date('2026-02-01T12:00:00.123Z'),
  }));
  const userRepoImpl = new AdminUserRepository(userRepo);
  const found = await userRepoImpl.findByEmail('a@x.com');
  const stored = (await ds.query(
    `SELECT (extract(epoch from created_at)*1000)::bigint::text AS created_ms,
            (extract(epoch from locked_until)*1000)::bigint::text AS locked_ms,
            created_at::text AS created_text, locked_until::text AS locked_text
       FROM admin_user WHERE id = $1`, [saved.id]))[0];
  R.adminUser = { saved: ser({ createdAt: saved.createdAt, lockedUntil: saved.lockedUntil }), found: ser(found), stored };

  // 2) admin_session: 생성, eager adminUser, 연장, 정리, 삭제
  const sessRepo = new AdminSessionRepository(repoOf('admin_session'));
  await sessRepo.create(saved.id, 'tok-hash-1', new Date('2026-03-01T00:00:00.500Z'));
  const s1 = await sessRepo.findByTokenHash('tok-hash-1');
  R.session = {
    found: s1 && { id: s1.id, tokenHash: s1.tokenHash, expiresAt: ser(s1.expiresAt), createdAtIsDate: s1.createdAt instanceof Date, adminUser: ser(s1.adminUser) },
    missing: await sessRepo.findByTokenHash('nope'),
  };
  await sessRepo.extend(s1.id, new Date('2026-04-01T00:00:00.000Z'));
  R.session.extended = ser((await sessRepo.findByTokenHash('tok-hash-1')).expiresAt);
  await sessRepo.create(saved.id, 'tok-hash-2', new Date('2025-01-01T00:00:00.000Z'));
  await sessRepo.deleteByAdminUserIdAndExpiresAtLessThanEqual(saved.id, new Date('2026-01-01T00:00:00.000Z'));
  R.session.afterExpiredCleanup = (await ds.query('SELECT token_hash FROM admin_session ORDER BY id')).map(r => r.token_hash);
  await sessRepo.deleteByTokenHash('tok-hash-1');
  R.session.afterDelete = (await ds.query('SELECT count(*)::int AS n FROM admin_session'))[0].n;

  // 3) admin_user 원자적 갱신 (update ... returning)
  await userRepo.update({ id: saved.id }, { failedLoginCount: 0, lockedUntil: null });
  const t0 = new Date('2026-02-01T00:00:00.000Z');
  const inc = [];
  for (let i = 0; i < 3; i++) inc.push(await userRepoImpl.incrementFailedLogins(saved.id, t0));
  await userRepoImpl.lock(saved.id, new Date('2026-02-01T01:00:00.000Z'));
  R.counter = {
    inc,
    incWhileLocked: await userRepoImpl.incrementFailedLogins(saved.id, new Date('2026-02-01T00:30:00.000Z')),
    clearWhileLocked: await userRepoImpl.clearFailuresIfUnlocked(saved.id, new Date('2026-02-01T00:30:00.000Z')),
    clearAfterExpiry: await userRepoImpl.clearFailuresIfUnlocked(saved.id, new Date('2026-02-01T02:00:00.000Z')),
    final: (await ds.query('SELECT failed_login_count, locked_until IS NULL AS unlocked FROM admin_user WHERE id = $1', [saved.id]))[0],
  };

  // 4) scrape_run: 고유 제약 위반 처리, timestamptz, distinct on
  const sr = new ScrapeRunRepository(repoOf('scrape_run'));
  const fmt = r => r && { id: r.id, type: r.type, target: r.target, trigger: r.trigger, status: r.status, createdAtIsDate: r.createdAt instanceof Date, startedAt: ser(r.startedAt), finishedAt: ser(r.finishedAt) };
  const p1 = await sr.createPending('cafeteria', 'campus-1');
  const p2 = await sr.createPending('cafeteria', 'campus-1'); // 같은 (타입, 대상) 활성 run: 고유 제약 위반 -> null 이어야 한다
  const p3 = await sr.createPending('shuttle');
  await ds.query(`UPDATE scrape_run SET status = 'succeeded', started_at = '2026-05-01T01:02:03.456Z', finished_at = '2026-05-01T01:02:04.789+09:00' WHERE id = $1`, [p1.id]);
  R.scrape = {
    first: fmt(p1), duplicate: p2, third: fmt(p3),
    byId: fmt(await sr.findById(p1.id)),
    latestPerType: (await sr.findLatestPerType()).map(r => r.id),
    lastSucceededPerTarget: (await sr.findLastSucceededPerTarget()).map(r => r.id),
    findManyByType: (await sr.findMany({ type: 'cafeteria', limit: 10 })).map(r => r.id),
    findManyCursor: (await sr.findMany({ cursor: p3.id, limit: 10 })).map(r => r.id),
  };

  // 5) shuttle_timetable: jsonb, 타임존 없는 timestamp
  const shRepo = repoOf('shuttle_timetable');
  const sh = await shRepo.save(shRepo.create({ routeName: 'r1', timetable: { a: [1, 2], b: '가' } }));
  await ds.query(`UPDATE shuttle_timetable SET updated_at = '2026-06-01 12:34:56.789' WHERE id = $1`, [sh.id]);
  const shFound = await shRepo.findOneBy({ routeName: 'r1' });
  R.shuttle = { timetable: shFound.timetable, updatedAt: ser(shFound.updatedAt) };
  await shRepo.update({ id: sh.id }, { timetable: { a: [3] } });
  R.shuttle.afterUpdate = {
    timetable: (await shRepo.findOneBy({ id: sh.id })).timetable,
    updatedAtChanged: (await ds.query(`SELECT updated_at > '2026-06-01 12:34:56.789' AS changed FROM shuttle_timetable WHERE id = $1`, [sh.id]))[0].changed,
  };

  // 6) kakao-user (하이픈 테이블): 저장, 조회, 같은 id 재저장
  const users = new UsersRepository(repoOf('kakao-user'));
  const u1 = await users.save({ id: 'kakao-1', campusId: 1, departmentId: 1 });
  const u2 = await users.save({ id: 'kakao-1', campusId: 1, departmentId: 2 });
  R.user = {
    first: ser(u1), second: ser(u2), found: ser(await users.findById('kakao-1')), missing: await users.findById('nobody'),
    rows: (await ds.query('SELECT id, department_id FROM "kakao-user" ORDER BY id')),
  };

  // 7) 공개 조회: 식당, 식단(Date를 where로), 학사 일정(Date를 QueryBuilder 파라미터로)
  const diets = new CafeteriaDietsRepository(repoOf('cafeteria_diet'));
  R.cafeteria = ser(await repoOf('cafeteria').findOneBy({ id: 1 }));
  R.dietUtcMidnight = ser(await diets.findByCafeteriaIdAndDateAndTime(1, new Date('2026-03-02'), 'LUNCH'));
  R.dietLocalMidnight = ser(await diets.findByCafeteriaIdAndDateAndTime(1, new Date(2026, 2, 2), 'LUNCH'));
  R.campus = ser(await repoOf('campus').find());
  R.department = ser(await repoOf('department').findOneBy({ id: 1 }));
  const cal = new AcademicCalendarsRepository(repoOf('academic_calendar'));
  R.calendar = ser(await cal.findByYearAndMonth(2030, 3, 1));

  capture = false;
  const base = `${label}.${procTz.replace('/', '_')}.${dbTz.replace('/', '_')}`;
  fs.writeFileSync(path.join(OUT, `${base}.results.json`), JSON.stringify(R, null, 2) + '\n');
  fs.writeFileSync(path.join(OUT, `${base}.sql.json`), JSON.stringify(queries, null, 2) + '\n');
  console.log(`wrote ${base}: ${Object.keys(R).length} groups, ${queries.length} queries`);
  await ds.destroy();
}

main().catch(e => { console.error('VERIFY FAILED:', e); process.exit(1); });
```

- [ ] **Step 5: 실행 스크립트 `run-verify.sh`와 비교 스크립트 `compare.sh` 작성**

`$SCRATCH/run-verify.sh`:
```bash
#!/bin/bash
# 사용법: run-verify.sh <label>  (api 빌드 후 3개 타임존 조합으로 검증 실행)
set -euo pipefail
LABEL=$1
S=/private/tmp/claude-501/s/654656308385/scratchpad/typeorm
cd /Users/dongho/Desktop/Github/Server-Node
pnpm --filter @connectgnu/api build > "$S/baseline/build-$LABEL.log" 2>&1
for combo in "UTC UTC" "Asia/Seoul Asia/Seoul" "UTC Asia/Seoul"; do
  set -- $combo
  TZ=$1 node "$S/verify-db.js" "$LABEL" 54397 "$2"
done
```
`$SCRATCH/compare.sh`:
```bash
#!/bin/bash
# 사용법: compare.sh  (before와 after의 results, sql을 조합별로 비교하고 차이 줄 수를 출력)
S=/private/tmp/claude-501/s/654656308385/scratchpad/typeorm/results
total=0
for kind in results sql; do
  for combo in UTC.UTC Asia_Seoul.Asia_Seoul UTC.Asia_Seoul; do
    n=$(diff <(python3 -m json.tool --sort-keys "$S/before.$combo.$kind.json") <(python3 -m json.tool --sort-keys "$S/after.$combo.$kind.json") | wc -l | tr -d ' ')
    echo "$kind $combo diff_lines=$n"
    total=$((total + n))
  done
done
echo "TOTAL_DIFF_LINES=$total"
```

- [ ] **Step 6: 기준 결과 저장과 결정성 확인**

Run:
```bash
chmod +x /private/tmp/claude-501/s/654656308385/scratchpad/typeorm/*.sh
S=/private/tmp/claude-501/s/654656308385/scratchpad/typeorm
$S/run-verify.sh before 2>&1 | tail -6
mkdir -p $S/results-run1 && cp $S/results/before.* $S/results-run1/
$S/run-verify.sh before 2>&1 | tail -3
diff -rq $S/results-run1 $S/results > /dev/null && echo DETERMINISTIC || diff -r $S/results-run1 $S/results | head -20
```
Expected: 6개 파일(`results`와 `sql` × 3 조합) 생성, 마지막에 `DETERMINISTIC`. 값이 비결정적이면(예: 시각이나 생성 순서에 의존) 해당 필드를 `verify-db.js`에서 제거하거나 고정해 다시 실행하고 `Ruling:`을 남긴다. 스크립트가 `VERIFY FAILED`로 끝나면 오류를 읽고 스크립트를 고친다(예: 실제 컬럼 이름이나 저장소 클래스 경로). 이 단계에서 **업그레이드 전 상태의 기준 결과**가 확정된다.

- [ ] **Step 7: 기준 결과를 눈으로 확인**

Run: `python3 -m json.tool /private/tmp/claude-501/s/654656308385/scratchpad/typeorm/results/before.UTC.UTC.results.json | head -70`
Expected: `adminUser.stored.created_ms`가 `1768446245678`(= 2026-01-15T03:04:05.678Z), `counter.inc`가 `[1,2,3]`, `counter.incWhileLocked`가 `null`, `counter.clearWhileLocked`가 `false`, `counter.clearAfterExpiry`가 `true`, `scrape.duplicate`가 `null`이다. 기대와 다르면 스크립트 오류이므로 Step 4로 돌아가 원인을 확인한다.

- [ ] **Step 8: 기준 Docker 이미지 파일 목록**

Run:
```bash
cd /Users/dongho/Desktop/Github/Server-Node && B=/private/tmp/claude-501/s/654656308385/scratchpad/typeorm/baseline
for app in api batch; do
  docker build -q -f apps/$app/Dockerfile --target prod -t typeorm-$app:before . > /dev/null
  docker run --rm --entrypoint sh typeorm-$app:before -c 'pwd; ls dist | head -50; ls node_modules | wc -l' > $B/image-$app.before.txt 2>&1
  docker image inspect typeorm-$app:before --format '{{.Size}}' >> $B/image-$app.before.txt
done
tail -2 $B/image-api.before.txt; git status --porcelain | head -3
```
Expected: 파일 목록 저장됨, `git status`에 출력 없음(저장소 변경 없음).

---

### Task 2: typeorm, pg, ts-node 통일 (catalog)

**Files:**
- Modify: `pnpm-workspace.yaml`
- Modify: `apps/api/package.json`, `apps/batch/package.json`
- Modify: `pnpm-lock.yaml` (pnpm이 생성)
- Modify (필요 시에만): 컴파일 오류가 나는 `apps/api/src/**`, `apps/batch/src/**`

**Interfaces:**
- Consumes: Task 1의 기준 로그와 테스트 수
- Produces: 두 앱이 `typeorm` 1.1.4, `pg` 8.21.x, `ts-node` 10.9.x를 `catalog:`로 참조

- [ ] **Step 1: catalog에 세 패키지 추가**

`pnpm-workspace.yaml`의 `catalog:` 블록에 알파벳 순서를 지켜 추가한다.
```yaml
  pg: ^8.21.0
```
(`nest-winston` 다음, `reflect-metadata` 앞)
```yaml
  ts-node: ^10.9.2
  typeorm: ^1.1.4
```
(`ts-jest` 다음, `typescript` 앞. `ts-node`가 먼저, `typeorm`이 그다음)

- [ ] **Step 2: 두 앱의 `package.json`을 `catalog:` 참조로 전환**

Run:
```bash
cd /Users/dongho/Desktop/Github/Server-Node && node -e '
const fs=require("fs");
for(const app of ["api","batch"]){const f=`apps/${app}/package.json`;const p=JSON.parse(fs.readFileSync(f,"utf8"));let n=0;
 for(const sec of ["dependencies","devDependencies"]) for(const k of ["typeorm","pg","ts-node"]) if(p[sec]&&k in p[sec]){p[sec][k]="catalog:";n++;}
 fs.writeFileSync(f,JSON.stringify(p,null,2)+"\n");console.log(app,"converted",n);}'
git diff --stat | tail -4
```
Expected: `api converted 3`, `batch converted 3`, 변경 파일은 `pnpm-workspace.yaml`과 두 `package.json`뿐이다. 포맷 변경이 섞이지 않았는지 `git diff apps/api/package.json | grep -E '^[+-] '`로 확인한다(6줄 변경, 각 앱에서 typeorm, pg, ts-node).

- [ ] **Step 3: 설치와 해석 버전 확인**

Run:
```bash
cd /Users/dongho/Desktop/Github/Server-Node && pnpm install --config.confirmModulesPurge=false > /tmp/t2-install.log 2>&1; echo "exit=$?"; grep -nE "ERR|unmet|Issues with peer" /tmp/t2-install.log | head; sed -n '/Issues with peer/,/^Done/p' /tmp/t2-install.log | head -20; rm -f /tmp/t2-install.log
for a in api batch; do echo "== $a"; pnpm --filter @connectgnu/$a ls typeorm pg ts-node @nestjs/typeorm 2>&1 | grep -E "typeorm|pg |ts-node"; done
```
Expected: `exit=0`, 두 앱 모두 `typeorm 1.1.4`, `pg 8.21.x`, `ts-node 10.9.x`, `@nestjs/typeorm 11.0.1`. 새 peer 경고가 있으면 내용을 읽고 `Ruling:`으로 기록한다(예: typeorm의 선택적 peer).

- [ ] **Step 4: api 빌드와 테스트**

Run:
```bash
cd /Users/dongho/Desktop/Github/Server-Node
pnpm --filter @connectgnu/api build 2>&1 | tail -30
pnpm --filter @connectgnu/api test 2>&1 | grep -E "^Tests:|^Test Suites:|✕|FAIL" | head
```
Expected: 컴파일 오류 없음, `Tests: 167 passed, 167 total`. 오류가 나면 메시지를 읽고 최소 수정한다. 예상되는 후보는 다음과 같다. (a) typeorm 1.x의 타입 변경(예: `FindOptionsWhere`, `QueryFailedError` import 경로), (b) 제거된 API(검색 결과 사용 0건이므로 가능성 낮음), (c) typeorm 1.x가 CJS `require`를 지원하지 않아 api의 `module: commonjs` 빌드나 실행이 깨지는 경우. **(c)는 설계 변경이 필요한 사안이므로 중단하고 사용자에게 알린다.**

- [ ] **Step 5: batch 빌드와 테스트**

Run: `pnpm --filter @connectgnu/batch build 2>&1 | tail -10 && pnpm --filter @connectgnu/batch test 2>&1 | grep -E "^Tests:|✕|FAIL" | head`
Expected: 오류 없음, `Tests: 87 passed, 87 total`.

- [ ] **Step 6: lint, knip, 루트 테스트**

Run:
```bash
cd /Users/dongho/Desktop/Github/Server-Node
for app in api batch; do for t in lint:check knip; do pnpm --filter @connectgnu/$app $t > /dev/null 2>&1; echo "$app $t exit=$?"; done; done
pnpm test 2>&1 | grep -E "^Tests:|Tests  "
```
Expected: 4개 모두 `exit=0`, api 167, batch 87, admin 126 통과.

- [ ] **Step 7: Commit**

```bash
git add pnpm-workspace.yaml apps/api/package.json apps/batch/package.json pnpm-lock.yaml
git commit -m "⬆️ deps: typeorm 1.1.4, pg, ts-node를 두 앱에서 catalog로 통일"
```
(코드 수정이 있었다면 해당 파일을 함께 추가하지 말고, 별도 커밋 `🐛 fix: typeorm 1.x 호환을 위한 수정`으로 나눈다.)

---

### Task 3: DB 동작 전후 비교

**Files:**
- 저장소 변경은 비교 결과가 요구할 때만 (아래 Step 4)

**Interfaces:**
- Consumes: Task 1의 `run-verify.sh`, `compare.sh`, `results/before.*`
- Produces: `$SCRATCH/results/after.*`, 차이 분류 기록

- [ ] **Step 1: 업그레이드 후 검증 실행**

Run: `/private/tmp/claude-501/s/654656308385/scratchpad/typeorm/run-verify.sh after 2>&1 | tail -6`
Expected: 6개 파일 생성. `VERIFY FAILED`가 나오면 오류를 읽는다. 스크립트 오류가 아니라 typeorm 1.x에서 실제로 실패하는 경우(예: where의 undefined 오류, 글롭 로딩 실패)는 **그 자체가 중요한 발견**이므로 오류 메시지와 발생 위치를 기록하고 Step 4로 간다.

- [ ] **Step 2: 전후 비교**

Run: `/private/tmp/claude-501/s/654656308385/scratchpad/typeorm/compare.sh`
Expected: `TOTAL_DIFF_LINES=0`이 이상적이다. `results`와 `sql` 어느 쪽이든 차이가 있으면 Step 3으로 간다. 0이면 Step 5로 간다.

- [ ] **Step 3: 차이 분류**

Run (차이가 있는 조합과 종류별로):
```bash
S=/private/tmp/claude-501/s/654656308385/scratchpad/typeorm/results
diff <(python3 -m json.tool --sort-keys $S/before.UTC.UTC.results.json) <(python3 -m json.tool --sort-keys $S/after.UTC.UTC.results.json) | head -60
diff <(python3 -m json.tool --sort-keys $S/before.UTC.UTC.sql.json) <(python3 -m json.tool --sort-keys $S/after.UTC.UTC.sql.json) | head -60
```
각 차이를 다음 둘 중 하나로 분류해 `Ruling:`으로 기록한다.
- **(a) 표기만 다른 차이**: 같은 의미의 SQL(공백, 따옴표, 별칭 이름), 같은 결과. 허용한다.
- **(b) 값이 달라지는 차이**: 저장되는 시각(epoch ms), 조회되는 Date의 값, `date` 컬럼이 문자열과 Date로 바뀜, `returning`의 `raw` 형태, 오류 처리 결과(`duplicate`가 `null`이 아님), 행 수 변화 등. **반드시 보정하거나 사용자에게 알린다.**

Review Focus 1~5에 해당하는 항목은 결과 JSON의 다음 키로 확인한다. `adminUser.stored`와 `session.*`(1), `dietUtcMidnight`, `dietLocalMidnight`, `calendar`(2), `counter`(3), `user`와 `sql`의 `kakao-user` 쿼리(4), `scrape.duplicate`와 `session.found.adminUser`(5).

- [ ] **Step 4: (b) 차이가 있을 때만: 최소 보정**

원인별로 가장 작은 보정을 택한다. 코드를 바꾸기 전에 `systematic-debugging`으로 원인을 확정한다.
- `timestamptz` 값이 틀어진다: 해당 엔티티의 `@Column`에 명시적 타입과 변환을 지정하는 방안을 검토한다. 어느 엔티티의 어떤 컬럼인지 사용자에게 알린다.
- `date` 컬럼이 Date에서 문자열로 바뀐다: 엔티티 컬럼 선언(`type: 'date'`)과 소비하는 코드(`DietTime`, 서비스의 날짜 비교)를 확인한다.
- `returning` 결과 형태가 달라진다: `result.raw` 접근을 새 형태에 맞게 수정하고 `admin-user.repository.ts`의 단위 테스트를 보강한다.
- `kakao-user` 명명 때문에 SQL이나 결과가 달라진다: `@typeorm/legacy-naming-strategies`를 적용하는 방안과, 엔티티 이름을 바꾸는 방안(스키마 변경이 필요하므로 이번 범위 밖)을 비교해 사용자에게 알린다.
- 보정 후에는 `run-verify.sh after`와 `compare.sh`를 다시 실행해 0이 될 때까지 반복한다(같은 원인으로 3번까지). 코드 변경은 별도 커밋 `🐛 fix: typeorm 1.x에서 달라진 <무엇> 보정`으로 남기고, 가능하면 해당 동작을 고정하는 단위 테스트를 추가한다.

- [ ] **Step 5: 전체 검사와 Commit (보정이 있었을 때만)**

Run: `cd /Users/dongho/Desktop/Github/Server-Node && for app in api batch; do for t in lint:check knip test build; do pnpm --filter @connectgnu/$app $t > /dev/null 2>&1; echo "$app $t exit=$?"; done; done`
Expected: 8개 모두 `exit=0`. 보정 커밋이 없으면 이 Task는 커밋 없이 `Ruling:`과 비교 결과만 ledger에 남긴다.

---

### Task 4: Docker 기동 확인과 마무리

**Files:**
- 코드 변경 없음 (문제가 발견되면 해당 Task의 파일을 수정)

**Interfaces:**
- Consumes: Task 1의 `typeorm-db`(임시 Postgres, 전체 스키마 적용됨), `baseline/image-*.before.txt`
- Produces: 비교 결과(PR 설명용)

- [ ] **Step 1: 이미지 빌드와 api 기동**

Run:
```bash
cd /Users/dongho/Desktop/Github/Server-Node
docker build -q -f apps/api/Dockerfile --target prod -t typeorm-api:final . >/dev/null && docker build -q -f apps/batch/Dockerfile --target prod -t typeorm-batch:final . >/dev/null && echo BUILD_OK
docker network inspect typeorm-net >/dev/null 2>&1 || docker network create typeorm-net >/dev/null
docker network connect typeorm-net typeorm-db 2>/dev/null || true
docker rm -f typeorm-api-final typeorm-batch-final typeorm-batch-before >/dev/null 2>&1
docker run -d --name typeorm-api-final --network typeorm-net -p 13113:3000 -e DB_HOST=typeorm-db -e DB_PORT=5432 -e DB_USERNAME=postgres -e DB_PASSWORD=pw -e DB_DATABASE=app typeorm-api:final >/dev/null
for i in $(seq 1 30); do curl -sf localhost:13113/api/health && break; sleep 1; done; echo
docker exec typeorm-api-final node -e "require('argon2').hash('x').then(h=>console.log('argon2 ok',h.length))"
docker logs typeorm-api-final 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | grep -iE "error|TypeORMError|unhandled" | head -5; echo "(error scan done)"
```
Expected: `BUILD_OK`, `{"status":"ok","database":"up"}`, `argon2 ok`, 오류 스캔에 출력 없음.

- [ ] **Step 2: 어드민 로그인 흐름을 실제 DB로 확인 (선택이 아닌 필수)**

임시 DB에 어드민 사용자를 하나 만들고 로그인과 세션 쿠키 흐름을 실제 HTTP로 확인한다. 비밀번호 해시는 api 이미지의 argon2로 만든다.
```bash
H=$(docker exec typeorm-api-final node -e "require('argon2').hash('pw-123456').then(h=>process.stdout.write(h))")
docker exec -i typeorm-db psql -U postgres -d app -c "INSERT INTO admin_user (email, password_hash) VALUES ('admin@example.com', '$H') ON CONFLICT (email) DO NOTHING;" 
curl -s -i -c /tmp/typeorm-cj -X POST localhost:13113/api/admin/auth/login -H 'content-type: application/json' -d '{"email":"admin@example.com","password":"pw-123456"}' | grep -iE "HTTP/|set-cookie" | sed 's/admin_session=[^;]*/admin_session=<redacted>/'
curl -s -b /tmp/typeorm-cj localhost:13113/api/admin/auth/me; echo
curl -s -i -b /tmp/typeorm-cj -X POST localhost:13113/api/admin/auth/logout | head -1
curl -s -o /dev/null -w "after logout /me: %{http_code}\n" -b /tmp/typeorm-cj localhost:13113/api/admin/auth/me
rm -f /tmp/typeorm-cj
```
Expected: 로그인 `200`과 `Set-Cookie`(HttpOnly, SameSite=Lax, Path=/api/admin, Max-Age=86400). 쿠키는 `NODE_ENV=production`일 때만 Secure가 붙어 http 요청에서 다시 전송되지 않으므로, 이 검증용 api 컨테이너는 `NODE_ENV`를 지정하지 않고 띄운다(Step 1의 `docker run`), `/me`가 이메일을 반환, 로그아웃 후 `/me`는 `401`. (nginx를 거치지 않으므로 `/api/admin/` 접근 제한은 적용되지 않는다.) 비밀번호와 쿠키 값은 출력에 남기지 않는다.

- [ ] **Step 3: batch 기동 확인**

Run:
```bash
docker run -d --name typeorm-batch-final --network typeorm-net -e DB_HOST=typeorm-db -e DB_PORT=5432 -e DB_USERNAME=postgres -e DB_PASSWORD=pw -e DB_DATABASE=app -e NODE_ENV=production typeorm-batch:final >/dev/null
docker run -d --name typeorm-batch-before --network typeorm-net -e DB_HOST=typeorm-db -e DB_PORT=5432 -e DB_USERNAME=postgres -e DB_PASSWORD=pw -e DB_DATABASE=app -e NODE_ENV=production typeorm-batch:before >/dev/null
sleep 12
for tag in before final; do echo "== batch $tag: $(docker inspect typeorm-batch-$tag --format '{{.State.Status}} exit={{.State.ExitCode}} restarts={{.RestartCount}}')"; docker logs typeorm-batch-$tag 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | grep -E "ERROR|TypeORMError" | cut -c1-140 | sort | uniq -c | head -4; done
```
Expected: 두 이미지 모두 `running exit=0 restarts=0`. 외부 사이트에 접속하지 못해서 나는 잡 오류 로그는 이전/이후가 같은 종류여야 한다. **이전과 달리 `TypeORMError`가 새로 나오면 중요한 발견이다.**

- [ ] **Step 4: 이미지 파일 목록 비교**

Run:
```bash
B=/private/tmp/claude-501/s/654656308385/scratchpad/typeorm/baseline
for app in api batch; do
  docker run --rm --entrypoint sh typeorm-$app:final -c 'pwd; ls dist | head -50; ls node_modules | wc -l' > $B/image-$app.after.txt 2>&1
  docker image inspect typeorm-$app:final --format '{{.Size}}' >> $B/image-$app.after.txt
  echo "== $app"; diff $B/image-$app.before.txt $B/image-$app.after.txt
done
```
Expected: `dist` 목록은 같고, `node_modules` 개수와 이미지 크기는 달라질 수 있다. `dist`에서 파일이 빠졌거나 불필요한 패키지가 생겼는지 본다.

- [ ] **Step 5: 내가 만든 임시 리소스 정리**

Run:
```bash
docker rm -f typeorm-api-final typeorm-batch-final typeorm-batch-before typeorm-db >/dev/null 2>&1
docker network rm typeorm-net >/dev/null 2>&1
docker rmi typeorm-api:before typeorm-batch:before typeorm-api:final typeorm-batch:final >/dev/null 2>&1; echo cleaned
echo "남은 typeorm- 컨테이너: $(docker ps -a --format '{{.Names}}' | grep -c '^typeorm-')  이미지: $(docker images --format '{{.Repository}}' | grep -c '^typeorm-')"
cd /Users/dongho/Desktop/Github/Server-Node && git status --porcelain | head -3 && git log --oneline dev..HEAD
```
Expected: `cleaned`, 남은 리소스 0, 작업 트리 깨끗, 커밋 목록에 스펙, 계획, 버전 통일(그리고 있다면 보정) 커밋이 보인다. 사용자의 다른 컨테이너는 건드리지 않는다.

- [ ] **Step 6: 후속 확인 사항 정리 (사용자에게 전달)**

최종 보고에 아래를 포함한다.
- 전후 DB 비교 결과(조합별 차이 줄 수, (a)/(b) 분류와 보정 내용)
- 이미지 크기 변화, 테스트 수(api 167, batch 87, admin 126)
- 일회성 검증이라 이후 변경은 자동으로 검증되지 않는다는 점과, 통합 테스트와 CI의 Postgres 서비스를 별도 작업으로 할 수 있다는 점
- push와 PR 생성은 사용자 확인 후 진행한다.

# pnpm workspace 전환 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** api, batch, admin을 하나의 pnpm workspace로 묶고 `apps/`, `infra/` 구조로 재배치하되, 동작과 서버 배포 결과는 바꾸지 않는다.

**Architecture:** 폴더 이동(`git mv`)과 설정 변경을 별도 커밋으로 나눈다. 락 파일은 루트 하나로 통합하고, Docker는 저장소 루트를 context로 쓰되 `pnpm deploy`로 앱별 prod 의존성만 이미지에 담는다. CI/CD는 경로만 바꾸고 job 이름, 이미지 이름, 서버 도착 파일 위치는 유지한다.

**Tech Stack:** pnpm 9.9.0 workspace, NestJS(api 9 / batch 11, 이번 단계에서는 버전 유지), React/Vite(admin), Docker(Buildx), GitHub Actions, Supabase CLI

**Spec:** `docs/superpowers/specs/2026-12-28-pnpm-workspace-design.md`

## Global Constraints

스펙에서 그대로 가져온 값이다. 모든 Task에 암묵적으로 적용된다.

- pnpm 버전은 루트 `package.json`의 `"packageManager": "pnpm@9.9.0"` 하나로만 관리한다. 앱의 `package.json`에서는 `packageManager`를 제거한다.
- `pnpm-workspace.yaml`은 `packages: ['apps/*', 'libs/*']`. `libs/` 폴더는 이번에 만들지 않는다.
- 패키지 이름: `@connectgnu/api`, `@connectgnu/batch`, `@connectgnu/admin`
- 최종 최상위 구조: `apps/{api,batch,admin}`, `infra/`, `supabase/`(위치 유지), `docs/`, `.github/`, `.husky/`
- Docker 베이스 이미지는 `node:24.22.1-slim` 그대로. 이미지 이름은 `connect-gnu-node`, `connect-gnu-batch` 그대로. 운영 플랫폼은 `linux/arm64`.
- CI의 **workflow 이름과 job 이름은 바꾸지 않는다.** (`Lint, Test and Build`, `Test, Typecheck and Build`)
- 서버 `/opt/connectgnu/api`에 도착하는 파일 위치는 이동 전과 같아야 한다. scp `strip_components`: compose, nginx는 `1`, admin 빌드 결과와 스크립트는 `3`.
- `db-migrate.yml`은 수정하지 않는다.
- 소스 코드는 수정하지 않는다. (이동으로 깨지는 상대 경로가 있을 때만 예외)
- Nest 버전 통일, 공용 `libs/*` 추출, DDD 정리, Turborepo, prettier 통일은 이번 범위가 아니다.
- 커밋 메시지는 저장소 관례(이모지 + 타입 + 한국어)를 따르고 끝에 `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` 줄을 붙인다.
- 푸시와 PR 생성은 사용자가 요청할 때만 한다.

## Review Focus

스펙이 암시하지만 개별 Task 테스트가 놓치기 쉬운 실패 양상이다. 각 줄은 담당 Task에 검증 단계가 있다.

1. **락 파일 통합 후 직접 의존성 버전이 조용히 바뀐다.** 기대: 세 앱의 직접 의존성 해석 버전이 이동 전과 같거나, 다르면 목록으로 보고된다. → Task 2
2. **이미지에 `dist` 또는 prod `node_modules`가 빠지거나 다른 앱 파일이 섞인다.** 기대: 이미지 내용이 기준선 이미지와 같다. → Task 3
3. **운영 플랫폼(arm64)에서 네이티브 모듈(argon2)이 동작하지 않는다.** 기대: arm64 이미지에서 argon2 해시가 동작한다. → Task 3
4. **scp 경로 계산 실수로 서버 파일 위치가 달라진다.** 기대: 모든 소스의 서버 도착 경로가 이동 전과 같다. → Task 6
5. **CI `paths` 필터에서 루트 workspace 파일이 빠져 락 파일만 바꾼 PR에서 CI가 안 돈다.** 기대: 모든 CI와 CD의 `paths`에 루트 락 파일이 있다. → Task 5, 6
6. **로컬 실행 위치가 바뀌어 `.env`를 못 읽는다.** (`ConfigModule.forRoot()`는 실행 위치의 `.env`를 읽는다) 기대: README가 `apps/api`에서 실행하고 `.env`를 거기에 두라고 안내한다. → Task 7

---

## 사전 정보

- 작업 디렉터리: `/Users/dongho/Desktop/Github/Server-Node`
- 기준선 저장 위치(이하 `$BASE`): `/private/tmp/claude-501/s/654656308385/scratchpad/baseline`
- 로컬 환경: macOS arm64, node v22.20.0, pnpm 9.9.0, `actionlint`·`jq`·`ruby` 설치됨, **Docker 데몬은 꺼져 있음**
- 현재 브랜치는 `dev`이고 스펙 파일만 추적되지 않은 상태다.

---

### Task 0: 브랜치 생성과 기준선 수집

이동 전 상태에서 "이동 후와 비교할 값"을 먼저 저장한다. 이 Task가 끝나면 이후 모든 검증이 비교 대상을 갖는다.

**Files:**
- Create (커밋): `docs/superpowers/specs/2026-12-28-pnpm-workspace-design.md`, `docs/superpowers/plans/2026-12-28-pnpm-workspace.md`
- Create (저장소 밖): `$BASE/*`

**Interfaces:**
- Produces: `$BASE/{api,batch,admin}-test.log`, `$BASE/{api,batch,admin}-checks.txt`, `$BASE/{api,batch,admin}-deps.json`, `$BASE/*.lock`, `$BASE/run.env`, 로컬 이미지 `baseline/api:prod`, `baseline/batch:prod`, `$BASE/image-*.txt`

- [ ] **Step 1: 브랜치 생성과 문서 커밋**

```bash
cd /Users/dongho/Desktop/Github/Server-Node
git switch -c chore/pnpm-workspace
git add docs/superpowers/specs/2026-12-28-pnpm-workspace-design.md docs/superpowers/plans/2026-12-28-pnpm-workspace.md
git commit -m "📝 docs: pnpm workspace 전환 스펙과 구현 계획 추가" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
mkdir -p /private/tmp/claude-501/s/654656308385/scratchpad/baseline
```

Expected: 브랜치 `chore/pnpm-workspace`, 커밋 1개.

- [ ] **Step 2: 기준선 — lint, knip, test, build 결과 저장**

각 앱에서 실행하고 종료 코드와 요약을 저장한다. 이동 전부터 실패하는 항목이 있으면 이후 실패와 구분하기 위해서다.

```bash
BASE=/private/tmp/claude-501/s/654656308385/scratchpad/baseline
cd /Users/dongho/Desktop/Github/Server-Node

run_checks() { # $1=name $2=dir $3...=commands
  name=$1; dir=$2; shift 2
  : > "$BASE/$name-checks.txt"
  for cmd in "$@"; do
    ( cd "$dir" && eval "$cmd" > "$BASE/$name-$(echo "$cmd" | tr ' :' '__').log" 2>&1 )
    echo "$cmd => exit $?" >> "$BASE/$name-checks.txt"
  done
}
run_checks api   services/api/app   "pnpm lint:check" "pnpm knip" "pnpm test" "pnpm build"
run_checks batch services/api/batch "pnpm lint:check" "pnpm knip" "pnpm test" "pnpm build"
run_checks admin admin              "pnpm test" "pnpm typecheck" "pnpm build"
cat "$BASE"/*-checks.txt
```

Expected: 각 줄에 `exit 0`. `exit 0`이 아닌 줄이 있으면 **그 항목은 이동 전부터 실패하던 것**이므로 기록해 두고 사용자에게 알린다. (이후 비교에서 "기준선과 같은 실패"로 취급)

- [ ] **Step 3: 기준선 — 테스트 통과 수 추출**

```bash
BASE=/private/tmp/claude-501/s/654656308385/scratchpad/baseline
grep -hE "^Tests:" "$BASE/api-pnpm_test.log"   | sed 's/^/api:   /'
grep -hE "^Tests:" "$BASE/batch-pnpm_test.log" | sed 's/^/batch: /'
grep -hE "Tests " "$BASE/admin-pnpm_test.log"  | sed 's/^/admin: /'
```

Expected: 앱별 한 줄씩(예: `api:   Tests:       123 passed, 123 total`). 이 값을 `$BASE/test-counts.txt`로도 저장한다.

```bash
{ grep -hE "^Tests:" "$BASE/api-pnpm_test.log" | sed 's/^/api:   /'
  grep -hE "^Tests:" "$BASE/batch-pnpm_test.log" | sed 's/^/batch: /'
  grep -hE "Tests " "$BASE/admin-pnpm_test.log" | sed 's/^/admin: /'; } > "$BASE/test-counts.txt"
```

- [ ] **Step 4: 기준선 — 직접 의존성 해석 버전과 락 파일 보관**

```bash
BASE=/private/tmp/claude-501/s/654656308385/scratchpad/baseline
cd /Users/dongho/Desktop/Github/Server-Node
( cd services/api/app   && pnpm ls --depth 0 --json > "$BASE/api-deps.json" )
( cd services/api/batch && pnpm ls --depth 0 --json > "$BASE/batch-deps.json" )
( cd admin              && pnpm ls --depth 0 --json > "$BASE/admin-deps.json" )
cp services/api/app/pnpm-lock.yaml   "$BASE/api.lock"
cp services/api/batch/pnpm-lock.yaml "$BASE/batch.lock"
cp admin/pnpm-lock.yaml              "$BASE/admin.lock"
cp pnpm-lock.yaml                    "$BASE/root.lock"
jq -r '.[0] | (.dependencies // {}) + (.devDependencies // {}) | length' "$BASE"/*-deps.json
```

Expected: 세 숫자가 출력되고 모두 0보다 크다.

- [ ] **Step 5: 기준선 — Docker 기동과 기준선 이미지 빌드**

```bash
BASE=/private/tmp/claude-501/s/654656308385/scratchpad/baseline
open -a Docker
until docker info >/dev/null 2>&1; do sleep 3; done
cd /Users/dongho/Desktop/Github/Server-Node
docker build --target prod -t baseline/api:prod   services/api/app
docker build --target prod -t baseline/batch:prod services/api/batch
for n in api batch; do
  echo "== $n" | tee "$BASE/image-$n.txt"
  docker image inspect -f 'size={{.Size}}' baseline/$n:prod | tee -a "$BASE/image-$n.txt"
  docker run --rm --entrypoint sh baseline/$n:prod -c 'ls -A /app; echo ---dist; find /app/dist -type f | sort; echo ---nm-top; ls -A /app/node_modules | sort' >> "$BASE/image-$n.txt"
done
tail -5 "$BASE/image-api.txt"
```

Expected: 두 이미지 빌드 성공, `image-*.txt`에 크기와 파일 목록이 저장된다. Docker 데몬이 안 뜨면 사용자에게 Docker Desktop 실행을 요청하고 중단한다.

- [ ] **Step 6: 기준선 — 컨테이너 기동 결과 저장**

로컬 Supabase DB(54322)에 붙여서 이동 전 이미지의 동작을 기록한다.

```bash
BASE=/private/tmp/claude-501/s/654656308385/scratchpad/baseline
cd /Users/dongho/Desktop/Github/Server-Node/services/api/app && pnpm db:start
cat > "$BASE/run.env" <<'EOF'
PORT=3000
DB_HOST=host.docker.internal
DB_PORT=54322
DB_USERNAME=postgres
DB_PASSWORD=postgres
DB_DATABASE=postgres
EOF
docker run -d --name base-api -p 3000:3000 --env-file "$BASE/run.env" baseline/api:prod
sleep 20
curl -s -o "$BASE/health-api.body" -w '%{http_code}\n' http://127.0.0.1:3000/api/health | tee "$BASE/health-api.code"
docker logs base-api 2>&1 | tail -20 > "$BASE/log-api.txt"
docker rm -f base-api

docker run -d --name base-batch --env-file "$BASE/run.env" baseline/batch:prod
sleep 20
docker inspect -f '{{.State.Status}} restarts={{.RestartCount}}' base-batch | tee "$BASE/state-batch.txt"
docker logs base-batch 2>&1 | tail -20 > "$BASE/log-batch.txt"
docker rm -f base-batch
```

Expected: api 헬스 응답 코드(보통 `200`), batch는 `running restarts=0`. 로컬 Supabase를 띄울 수 없으면(`db:start` 실패) 이 단계는 "DB 연결 실패 시의 로그"를 기준선으로 저장하고, 이후 비교도 같은 조건으로 한다. (사용자에게 보고)

---

### Task 1: 폴더 이동 (내용 수정 없음)

**Files:**
- Move: `services/api/app` → `apps/api`, `services/api/batch` → `apps/batch`, `admin` → `apps/admin`
- Move: `services/api/{docker-compose.yml,docker-compose.dev.yml,nginx,letsencrypt,.env.example}` → `infra/`
- Move (추적 안 됨): `services/api/.env.local` → `infra/.env.local`

**Interfaces:**
- Produces: Task 2 이후가 쓰는 최종 경로 구조

- [ ] **Step 1: 빌드 산출물 제거 (재생성 가능)**

`node_modules`의 pnpm 링크는 이동 후 어차피 새로 설치해야 하므로 먼저 지운다. 기준선은 Task 0에서 이미 저장했다.

```bash
cd /Users/dongho/Desktop/Github/Server-Node
rm -rf services/api/app/node_modules services/api/app/dist \
       services/api/batch/node_modules services/api/batch/dist \
       admin/node_modules admin/dist
```

- [ ] **Step 2: 이동**

```bash
cd /Users/dongho/Desktop/Github/Server-Node
mkdir -p apps infra
git mv services/api/app apps/api
git mv services/api/batch apps/batch
git mv admin apps/admin
git mv services/api/docker-compose.yml infra/docker-compose.yml
git mv services/api/docker-compose.dev.yml infra/docker-compose.dev.yml
git mv services/api/nginx infra/nginx
git mv services/api/letsencrypt infra/letsencrypt
git mv services/api/.env.example infra/.env.example
[ -f services/api/.env.local ] && mv services/api/.env.local infra/.env.local
[ -f services/api/.env ] && mv services/api/.env infra/.env
find services -type f
```

Expected: 마지막 `find`는 아무것도 출력하지 않거나 `.DS_Store` 같은 무의미한 파일만 출력한다. **그 외 파일이 나오면 삭제하지 말고 사용자에게 보고한다.**

- [ ] **Step 3: 남은 빈 폴더 정리**

```bash
cd /Users/dongho/Desktop/Github/Server-Node
find services -name .DS_Store -delete
find services -type d -empty -delete
ls services 2>&1 | head -1
```

Expected: `ls: services: No such file or directory`

- [ ] **Step 4: 이동만 있었는지 검증**

```bash
cd /Users/dongho/Desktop/Github/Server-Node
git add -A
git diff --cached --name-status -M | awk '{print substr($1,1,1)}' | sort | uniq -c
git diff --cached --name-status -M | grep -v '^R100' || echo "ALL RENAMES ARE 100% IDENTICAL"
```

Expected: 첫 명령은 `R`만 나온다(수정 `M`, 추가 `A`, 삭제 `D` 없음). 둘째 명령은 `ALL RENAMES ARE 100% IDENTICAL`. 다른 줄이 나오면 원인을 확인하고 해결한 뒤 진행한다.

- [ ] **Step 5: 커밋 (내용 수정이 없는 이동이므로 lint-staged 생략)**

`node_modules`를 지운 상태라 pre-commit의 eslint가 동작하지 않고, 이 커밋은 파일 내용이 100% 동일한 이동뿐이다. 이 커밋에 한해 `HUSKY=0`으로 hook을 건너뛴다. 이후 커밋은 hook을 정상 실행한다.

```bash
cd /Users/dongho/Desktop/Github/Server-Node
HUSKY=0 git commit -m "🚚 chore: 앱을 apps/, 배포 설정을 infra/로 이동" -m "내용 수정 없이 위치만 옮긴다. services/api/app -> apps/api, services/api/batch -> apps/batch, admin -> apps/admin, 나머지 -> infra" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
git log --oneline -2
```

Expected: 새 커밋이 보인다.

---

### Task 2: workspace 설정과 락 파일 통합

**Files:**
- Create: `pnpm-workspace.yaml`
- Modify: `package.json`, `apps/api/package.json`, `apps/batch/package.json`, `apps/admin/package.json`
- Delete: `pnpm-lock.yaml`(루트 옛 것, 재생성), `apps/api/pnpm-lock.yaml`, `apps/batch/pnpm-lock.yaml`, `apps/admin/pnpm-lock.yaml`, `apps/admin/pnpm-workspace.yaml`
- Create (재생성): `pnpm-lock.yaml`

**Interfaces:**
- Consumes: Task 1의 폴더 구조, Task 0의 `$BASE` 기준선
- Produces: 루트 `pnpm-lock.yaml`, 패키지 이름 `@connectgnu/{api,batch,admin}`, 루트 스크립트 `test`, `test:api`, `test:batch`, `test:admin`, `db:*`

- [ ] **Step 1: workspace 파일 작성**

`/Users/dongho/Desktop/Github/Server-Node/pnpm-workspace.yaml`:

```yaml
packages:
  - 'apps/*'
  - 'libs/*'
```

- [ ] **Step 2: 루트 `package.json` 교체**

```json
{
  "name": "server-node",
  "private": true,
  "packageManager": "pnpm@9.9.0",
  "scripts": {
    "prepare": "husky",
    "lint-staged": "lint-staged",
    "test": "pnpm -r --workspace-concurrency=1 test",
    "test:api": "pnpm --filter @connectgnu/api test",
    "test:batch": "pnpm --filter @connectgnu/batch test",
    "test:admin": "pnpm --filter @connectgnu/admin test",
    "db:start": "pnpm supabase start",
    "db:stop": "pnpm supabase stop",
    "db:pull": "pnpm supabase db pull",
    "db:push": "pnpm supabase db push",
    "db:migration": "pnpm supabase migration up",
    "db:reset": "pnpm supabase db reset"
  },
  "devDependencies": {
    "husky": "^9.1.7",
    "lint-staged": "^16.4.0",
    "supabase": "^2.78.1"
  }
}
```

- [ ] **Step 3: 앱 `package.json` 수정 (JSON 구조 유지, 이름·packageManager·db 스크립트·supabase 의존성)**

```bash
cd /Users/dongho/Desktop/Github/Server-Node
node -e '
const fs = require("fs");
const edit = (p, fn) => {
  const j = JSON.parse(fs.readFileSync(p, "utf8"));
  fn(j);
  fs.writeFileSync(p, JSON.stringify(j, null, 2) + "\n");
};
edit("apps/api/package.json", j => {
  j.name = "@connectgnu/api";
  delete j.packageManager;
  for (const k of Object.keys(j.scripts)) if (k.startsWith("db:")) delete j.scripts[k];
  delete j.devDependencies.supabase;
});
edit("apps/batch/package.json", j => { j.name = "@connectgnu/batch"; delete j.packageManager; });
edit("apps/admin/package.json", j => { j.name = "@connectgnu/admin"; delete j.packageManager; });
'
git diff --stat -- apps/*/package.json
git diff -- apps/*/package.json | grep -E '^[+-][^+-]'
```

Expected: 변경 줄은 `name`, `packageManager`, `db:*` 스크립트, `supabase` 의존성, 그리고 `test:e2e` 뒤 쉼표 정리 정도다. **이 외의 줄(포맷이 통째로 바뀐 등)이 보이면 `git checkout -- apps/*/package.json` 후 수동 편집으로 바꾼다.**

- [ ] **Step 4: 옛 락 파일과 admin의 workspace 파일 제거, 이름 참조 확인**

```bash
cd /Users/dongho/Desktop/Github/Server-Node
git rm -q pnpm-lock.yaml apps/api/pnpm-lock.yaml apps/batch/pnpm-lock.yaml apps/admin/pnpm-lock.yaml apps/admin/pnpm-workspace.yaml
grep -rn "connectgnu-node" apps infra .github --exclude-dir=node_modules || echo "no stale package name refs"
```

Expected: `no stale package name refs`

- [ ] **Step 5: 설치와 락 파일 재생성**

```bash
cd /Users/dongho/Desktop/Github/Server-Node
pnpm install
ls pnpm-lock.yaml; find . -name pnpm-lock.yaml -not -path '*/node_modules/*'
pnpm install --frozen-lockfile
pnpm -r ls --depth -1 | head
```

Expected: `pnpm-lock.yaml`은 루트 한 개뿐이고, 두 번째 설치(`--frozen-lockfile`)가 성공한다. `pnpm -r ls`에 세 앱의 새 이름이 보인다. husky `prepare`가 실행돼도 오류가 없어야 한다.

- [ ] **Step 6: 직접 의존성 버전 비교 (Review Focus 1)**

```bash
BASE=/private/tmp/claude-501/s/654656308385/scratchpad/baseline
cd /Users/dongho/Desktop/Github/Server-Node
norm='(.[0] | (.dependencies // {}) + (.devDependencies // {}) | map_values(.version))'
for pair in "api:@connectgnu/api" "batch:@connectgnu/batch" "admin:@connectgnu/admin"; do
  n=${pair%%:*}; f=${pair##*:}
  pnpm --filter "$f" ls --depth 0 --json > "$BASE/$n-deps.after.json"
  if diff <(jq -S "$norm" "$BASE/$n-deps.json") <(jq -S "$norm" "$BASE/$n-deps.after.json"); then
    echo "$n: direct deps IDENTICAL"
  fi
done
```

Expected: 세 앱 모두 `direct deps IDENTICAL`. **다르면 diff를 그대로 사용자에게 보고하고 진행 여부를 묻는다.** (`supabase`가 api에서 사라지는 차이는 의도된 것이므로 diff에 나와도 정상이며, 보고 시 이 차이임을 명시한다.)

- [ ] **Step 7: 전체 패키지(transitive 포함) 버전 변화 보고**

```bash
BASE=/private/tmp/claude-501/s/654656308385/scratchpad/baseline
cat > "$BASE/lockdiff.py" <<'EOF'
import re, sys, collections

def versions(paths):
    d = collections.defaultdict(set)
    for p in paths:
        in_packages = False
        for line in open(p, encoding="utf-8"):
            if line.startswith("packages:"):
                in_packages = True
                continue
            if in_packages and re.match(r"^\S", line):
                in_packages = False
            if in_packages:
                m = re.match(r"^  '?(@?[^@\s']+)@([^:'\s]+)'?:\s*$", line)
                if m:
                    d[m.group(1)].add(m.group(2))
    return d

old = versions(sys.argv[1].split(","))
new = versions([sys.argv[2]])
changed = 0
for name in sorted(set(old) | set(new)):
    if old.get(name, set()) != new.get(name, set()):
        changed += 1
        print(f"{name}: old={sorted(old.get(name, []))} new={sorted(new.get(name, []))}")
print(f"-- {changed} packages differ (of {len(set(old) | set(new))})")
EOF
cd /Users/dongho/Desktop/Github/Server-Node
python3 "$BASE/lockdiff.py" "$BASE/api.lock,$BASE/batch.lock,$BASE/admin.lock,$BASE/root.lock" pnpm-lock.yaml | tee "$BASE/lockdiff.txt" | tail -40
```

Expected: 마지막 줄에 차이 나는 패키지 수가 나온다. 이 목록은 **참고용 보고 자료**이며, 직접 의존성이 같다면 transitive 차이는 허용한다. 목록을 최종 보고에 요약해 포함한다. (`supabase` 관련 패키지는 api에서 루트로 이동했을 뿐이므로 차이에 나와도 무시)

- [ ] **Step 8: 네이티브 모듈과 빌드 도구 동작 확인 (빌드 스크립트 허용 설정을 옮기지 않은 것의 검증)**

```bash
cd /Users/dongho/Desktop/Github/Server-Node
pnpm --filter @connectgnu/api exec node -e "require('argon2').hash('pw').then(h => console.log('argon2 ok', h.startsWith('\$argon2')))"
pnpm --filter @connectgnu/admin build | tail -3
```

Expected: `argon2 ok true`, admin 빌드 성공(`built in ...`). 실패하면 pnpm 빌드 스크립트 차단이 원인인지 확인하고 사용자에게 보고한다.

- [ ] **Step 9: 앱별 lint, knip, test, build와 기준선 비교**

```bash
BASE=/private/tmp/claude-501/s/654656308385/scratchpad/baseline
cd /Users/dongho/Desktop/Github/Server-Node
for f in api batch; do
  for c in lint:check knip test build; do
    pnpm --filter @connectgnu/$f $c > "$BASE/$f-after-$c.log" 2>&1; echo "$f $c => exit $?"
  done
done
for c in test typecheck build; do
  pnpm --filter @connectgnu/admin $c > "$BASE/admin-after-$c.log" 2>&1; echo "admin $c => exit $?"
done
echo "--- after"; grep -hE "^Tests:" "$BASE/api-after-test.log" "$BASE/batch-after-test.log"; grep -hE "Tests " "$BASE/admin-after-test.log"
echo "--- before"; cat "$BASE/test-counts.txt"
```

Expected: 모든 줄이 기준선(`$BASE/*-checks.txt`)과 같은 종료 코드. `Tests:` 통과 수가 이전과 같다. (api, batch의 knip이 `supabase` 같은 이동한 의존성 때문에 새로 실패하면 이 Task에서 해결: knip 설정이 없으므로 `apps/api/package.json`의 의존성 정리 문제인지 먼저 확인한다)

- [ ] **Step 10: 루트 스크립트 확인**

```bash
cd /Users/dongho/Desktop/Github/Server-Node
pnpm test 2>&1 | tail -15
pnpm run test:batch 2>&1 | grep -E "^Tests:"
```

Expected: `pnpm test`가 세 앱의 테스트를 모두 실행하고 성공한다.

- [ ] **Step 11: 커밋 (hook 정상 실행)**

```bash
cd /Users/dongho/Desktop/Github/Server-Node
git add -A
git status --short | grep -vE '^(M|A|D|R) ' || true
git commit -m "♻️ refactor: pnpm workspace 도입 및 락 파일 통합" -m "루트 pnpm-workspace.yaml 추가, 패키지 이름을 @connectgnu/*로 정리, supabase CLI와 db 스크립트를 루트로 이동" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

Expected: 커밋 성공. pre-commit(lint-staged)이 실패하면(루트 `lint-staged` 설정 부재 등) **오류를 그대로 사용자에게 보고하고 `--no-verify`로 우회하지 않는다.**

---

### Task 3: Dockerfile과 `.dockerignore`

**Files:**
- Create: `.dockerignore`
- Modify: `apps/api/Dockerfile`, `apps/batch/Dockerfile`
- Delete: `apps/api/.dockerignore`, `apps/batch/.dockerignore`

**Interfaces:**
- Consumes: Task 2의 패키지 이름, 루트 락 파일, Task 0의 `baseline/*:prod` 이미지와 `$BASE/image-*.txt`
- Produces: `docker build -f apps/<앱>/Dockerfile .`로 빌드되는 이미지(스테이지: api는 `base`, `build`, `dev`, `prod` / batch는 `base`, `build`, `prod`), Task 4가 쓰는 api `dev` 스테이지

- [ ] **Step 1: 루트 `.dockerignore` 작성**

`/Users/dongho/Desktop/Github/Server-Node/.dockerignore`:

```
.git
**/node_modules
**/dist
**/coverage
**/.env*
**/*.log
docs
supabase
infra
apps/admin/*
!apps/admin/package.json
```

`apps/admin`은 소스를 context에서 빼되 `package.json`만 남긴다. pnpm이 락 파일의 모든 workspace 항목(importers)과 매니페스트를 대조하므로, 서버 이미지에서도 모든 앱의 `package.json`이 필요하기 때문이다. (스펙 4.3의 "admin 제외"는 소스 제외를 뜻한다)

```bash
cd /Users/dongho/Desktop/Github/Server-Node
git rm -q apps/api/.dockerignore apps/batch/.dockerignore
```

- [ ] **Step 2: `apps/api/Dockerfile` 교체**

```dockerfile
# syntax=docker/dockerfile:1.5

FROM node:24.22.1-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN apt-get update \
  && apt-get install -y --no-install-recommends curl \
  && rm -rf /var/lib/apt/lists/*
RUN corepack enable
WORKDIR /app

# --------------------
# manifests: 의존성 설치에 필요한 파일만 먼저 복사한다.
# 소스만 바뀌면 이 레이어와 설치 레이어의 캐시가 유지된다.
# 락 파일이 모든 workspace를 기록하므로 모든 앱의 package.json이 필요하다.
# --------------------
FROM base AS manifests
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/api/package.json apps/api/package.json
COPY apps/batch/package.json apps/batch/package.json
COPY apps/admin/package.json apps/admin/package.json

# --------------------
# deps (dev): api와 그 의존 workspace의 전체 의존성
# --------------------
FROM manifests AS dev-deps
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter @connectgnu/api...

# --------------------
# build
# --------------------
FROM dev-deps AS build
COPY apps/api apps/api
RUN pnpm --filter @connectgnu/api build
# prod 의존성만 추린다. dist는 .gitignore 때문에 deploy 결과에서 빠질 수 있어 아래에서 직접 복사한다.
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm --filter @connectgnu/api deploy --prod /out

# --------------------
# dev runtime
# --------------------
FROM dev-deps AS dev
ENV NODE_ENV=development
COPY apps/api apps/api
CMD ["pnpm", "--filter", "@connectgnu/api", "start:dev"]

# --------------------
# prod runtime
# --------------------
FROM base AS prod
ENV NODE_ENV=production
COPY --from=build /out/node_modules /app/node_modules
COPY --from=build /app/apps/api/dist /app/dist

CMD ["node", "dist/main"]
```

- [ ] **Step 3: `apps/batch/Dockerfile` 교체**

기존 batch Dockerfile은 curl을 설치하지 않으므로 그대로 두고, dev 스테이지는 없다.

```dockerfile
# syntax=docker/dockerfile:1.5

FROM node:24.22.1-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable
WORKDIR /app

# --------------------
# manifests: 의존성 설치에 필요한 파일만 먼저 복사한다.
# 락 파일이 모든 workspace를 기록하므로 모든 앱의 package.json이 필요하다.
# --------------------
FROM base AS manifests
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/api/package.json apps/api/package.json
COPY apps/batch/package.json apps/batch/package.json
COPY apps/admin/package.json apps/admin/package.json

# --------------------
# build
# --------------------
FROM manifests AS build
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter @connectgnu/batch...
COPY apps/batch apps/batch
RUN pnpm --filter @connectgnu/batch build
# prod 의존성만 추린다. dist는 .gitignore 때문에 deploy 결과에서 빠질 수 있어 아래에서 직접 복사한다.
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm --filter @connectgnu/batch deploy --prod /out

# --------------------
# prod runtime
# --------------------
FROM base AS prod
ENV NODE_ENV=production
COPY --from=build /out/node_modules /app/node_modules
COPY --from=build /app/apps/batch/dist /app/dist

CMD ["node", "dist/main"]
```

- [ ] **Step 4: 이미지 빌드**

```bash
cd /Users/dongho/Desktop/Github/Server-Node
docker info >/dev/null 2>&1 || { open -a Docker; until docker info >/dev/null 2>&1; do sleep 3; done; }
docker build -f apps/api/Dockerfile   --target prod -t after/api:prod   .
docker build -f apps/batch/Dockerfile --target prod -t after/batch:prod .
```

Expected: 두 빌드 모두 성공. 실패 원인별 대응:
- `--frozen-lockfile`이 importers 불일치로 실패하면 → `.dockerignore`와 `COPY ... package.json` 줄이 모든 앱을 포함하는지 확인한다.
- `deploy`가 실패하면 → pnpm 9.9.0의 `deploy` 요구 조건 메시지를 그대로 사용자에게 보고한다.

- [ ] **Step 5: 이미지 내용을 기준선과 비교 (Review Focus 2)**

```bash
BASE=/private/tmp/claude-501/s/654656308385/scratchpad/baseline
for n in api batch; do
  echo "== $n" > "$BASE/image-$n.after.txt"
  docker image inspect -f 'size={{.Size}}' after/$n:prod >> "$BASE/image-$n.after.txt"
  docker run --rm --entrypoint sh after/$n:prod -c 'ls -A /app; echo ---dist; find /app/dist -type f | sort; echo ---nm-top; ls -A /app/node_modules | sort' >> "$BASE/image-$n.after.txt"
  echo "##### $n (size 줄은 별도 비교)"
  diff <(grep -v '^size=' "$BASE/image-$n.txt") <(grep -v '^size=' "$BASE/image-$n.after.txt") && echo "$n: file lists IDENTICAL"
  grep '^size=' "$BASE/image-$n.txt" "$BASE/image-$n.after.txt"
done
docker run --rm --entrypoint sh after/api:prod -c 'ls /app; find /app -path "*/apps/admin*" | head -3; find /app -name "*.tsx" | head -3' 
```

Expected: 각 앱 `file lists IDENTICAL`(의존성 버전이 달라진 패키지가 있으면 `nm-top` 목록에 차이가 날 수 있으며, 그 경우 Task 2 Step 7 보고와 대조해 설명한다). 이미지 크기는 기준선과 비슷하다(수 % 이내). 마지막 명령에서 admin 파일이나 `.tsx`가 나오면 안 된다.

- [ ] **Step 6: 컨테이너 기동과 헬스체크를 기준선과 비교**

```bash
BASE=/private/tmp/claude-501/s/654656308385/scratchpad/baseline
docker run -d --name after-api -p 3000:3000 --env-file "$BASE/run.env" after/api:prod
sleep 20
curl -s -o "$BASE/health-api.after.body" -w '%{http_code}\n' http://127.0.0.1:3000/api/health | tee "$BASE/health-api.after.code"
diff "$BASE/health-api.code" "$BASE/health-api.after.code" && diff "$BASE/health-api.body" "$BASE/health-api.after.body" && echo "api health IDENTICAL"
docker logs after-api 2>&1 | tail -20 > "$BASE/log-api.after.txt"
docker rm -f after-api

docker run -d --name after-batch --env-file "$BASE/run.env" after/batch:prod
sleep 20
docker inspect -f '{{.State.Status}} restarts={{.RestartCount}}' after-batch | tee "$BASE/state-batch.after.txt"
diff "$BASE/state-batch.txt" "$BASE/state-batch.after.txt" && echo "batch state IDENTICAL"
docker logs after-batch 2>&1 | tail -20 > "$BASE/log-batch.after.txt"
docker rm -f after-batch
```

Expected: `api health IDENTICAL`, `batch state IDENTICAL`. 다르면 `$BASE/log-*.after.txt`와 기준선 로그를 비교해 원인을 보고한다.

- [ ] **Step 7: 운영 플랫폼(arm64)에서 네이티브 모듈 동작 확인 (Review Focus 3)**

로컬이 arm64이므로 운영과 같은 플랫폼이다.

```bash
cd /Users/dongho/Desktop/Github/Server-Node
docker buildx build --platform linux/arm64 -f apps/api/Dockerfile --target prod -t after/api:arm64 --load .
docker run --rm --platform linux/arm64 --entrypoint node after/api:arm64 -e "require('argon2').hash('pw').then(h => console.log('argon2 ok', h.startsWith('\$argon2')))"
docker run --rm --platform linux/arm64 --entrypoint node after/api:arm64 -p "process.arch"
```

Expected: `argon2 ok true`, `arm64`.

- [ ] **Step 8: 개발용 `dev` 스테이지 빌드 확인**

```bash
cd /Users/dongho/Desktop/Github/Server-Node
docker build -f apps/api/Dockerfile --target dev -t after/api:dev .
docker run --rm --entrypoint sh after/api:dev -c 'ls /app/apps/api && command -v pnpm'
```

Expected: 빌드 성공, `apps/api`의 파일 목록과 `pnpm` 경로가 출력된다.

- [ ] **Step 9: 커밋**

```bash
cd /Users/dongho/Desktop/Github/Server-Node
git add -A
git commit -m "🐳 chore: Dockerfile을 루트 context와 pnpm deploy 기준으로 변경" -m "락 파일이 루트로 올라가 context를 저장소 루트로 바꾸고, pnpm deploy로 prod 의존성만 이미지에 담는다. 이미지 이름과 런타임 구성은 그대로" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 4: 개발용 compose와 `infra` 정리

**Files:**
- Modify: `infra/docker-compose.dev.yml`
- Check (수정 없음 확인): `infra/docker-compose.yml`, `infra/nginx/*`, `infra/letsencrypt/init-letsencrypt.sh`

**Interfaces:**
- Consumes: Task 3의 `apps/api/Dockerfile` `dev` 스테이지, `apps/batch/Dockerfile` `prod` 스테이지, `infra/.env.local`

- [ ] **Step 1: 개발용 compose의 app, batch 빌드 설정 수정**

`infra/docker-compose.dev.yml`에서 아래 두 부분을 교체한다.

기존:

```yaml
  app:
    build:
      context: ./app
      target: dev
    env_file:
      - .env.local
    volumes:
      - ./app:/app
      - /app/node_modules
```

변경:

```yaml
  app:
    build:
      context: ..
      dockerfile: apps/api/Dockerfile
      target: dev
    env_file:
      - .env.local
    volumes:
      - ../apps/api/src:/app/apps/api/src
```

기존:

```yaml
  batch:
    build:
      context: ./batch
      target: prod
```

변경:

```yaml
  batch:
    build:
      context: ..
      dockerfile: apps/batch/Dockerfile
      target: prod
```

- [ ] **Step 2: 운영 compose와 nginx가 수정 없이 유효한지 확인**

운영 `docker-compose.yml`의 상대 경로(`./nginx`, `./letsencrypt`, `./admin`)는 모두 compose 파일 기준이고 서버에는 `/opt/connectgnu/api`에 같은 구조로 복사되므로 수정이 필요 없다.

```bash
cd /Users/dongho/Desktop/Github/Server-Node
git diff --stat HEAD -- infra/docker-compose.yml infra/nginx infra/letsencrypt
grep -nE "services/|\.\./" infra/docker-compose.yml infra/nginx/* infra/letsencrypt/init-letsencrypt.sh || echo "no repo-path refs in infra prod files"
```

Expected: diff 없음, `no repo-path refs in infra prod files`

- [ ] **Step 3: 개발용 compose 검증**

```bash
cd /Users/dongho/Desktop/Github/Server-Node
ls infra/.env.local >/dev/null && docker compose -f infra/docker-compose.dev.yml config > /dev/null && echo "dev compose config OK"
docker compose -f infra/docker-compose.dev.yml build app batch
```

Expected: `dev compose config OK`, 빌드 성공.

- [ ] **Step 4: 개발 컨테이너 기동 확인**

```bash
cd /Users/dongho/Desktop/Github/Server-Node
docker compose -f infra/docker-compose.dev.yml up -d app
sleep 25
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3000/api/health
docker compose -f infra/docker-compose.dev.yml logs --tail 15 app
docker compose -f infra/docker-compose.dev.yml down
```

Expected: 헬스 응답 코드가 기준선(`$BASE/health-api.code`)과 같고, 로그에 watch 모드 기동이 보인다. 소스 마운트가 맞지 않아 `start:dev`가 실패하면 `volumes` 경로만 최소로 조정하고 어떤 값으로 바꿨는지 보고한다.

- [ ] **Step 5: 커밋**

```bash
cd /Users/dongho/Desktop/Github/Server-Node
git add -A
git commit -m "🐳 chore: 개발용 compose를 apps/ 경로 기준으로 수정" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 5: CI workflow 수정

**Files:**
- Modify (전체 교체): `.github/workflows/api-ci.yml`, `.github/workflows/batch-ci.yml`, `.github/workflows/admin-ci.yml`

**Interfaces:**
- Consumes: Task 2의 패키지 이름과 루트 락 파일, Task 3의 Dockerfile 경로
- Produces: workflow 이름 `API CI`, `Batch CI`, `Admin CI`, job 이름 `Lint, Test and Build`(api, batch)와 `Test, Typecheck and Build`(admin)는 **그대로**. api, batch에 새 job `Docker Build Check`. 이 CI들은 `workflow_call`로 CD에서 재사용된다.

- [ ] **Step 1: `api-ci.yml` 교체**

```yaml
name: API CI

on:
  pull_request:
    branches:
      - main
      - dev
    paths:
      - 'apps/api/**'
      - 'package.json'
      - 'pnpm-lock.yaml'
      - 'pnpm-workspace.yaml'
      - '.dockerignore'
      - '.github/workflows/api-ci.yml'

  workflow_call:

  workflow_dispatch:

permissions:
  contents: read

concurrency:
  group: api-ci-${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true

jobs:
  verify:
    name: Lint, Test and Build
    runs-on: ubuntu-latest

    steps:
      - name: Checkout Repository
        uses: actions/checkout@v7

      - name: Set up pnpm
        uses: pnpm/action-setup@v6
        with:
          package_json_file: package.json

      - name: Set up Node.js
        uses: actions/setup-node@v7
        with:
          node-version: 24
          cache: pnpm
          cache-dependency-path: pnpm-lock.yaml

      - name: Install Dependencies
        run: pnpm install --frozen-lockfile --filter @connectgnu/api...

      - name: Run Lint
        run: pnpm --filter @connectgnu/api lint:check

      - name: Run Knip
        run: pnpm --filter @connectgnu/api knip

      - name: Run Tests
        run: pnpm --filter @connectgnu/api test

      - name: Build
        run: pnpm --filter @connectgnu/api build

  # CD가 이 workflow를 재사용할 때는 github.event_name이 push이므로 건너뛴다.
  docker-build:
    name: Docker Build Check
    if: github.event_name == 'pull_request'
    runs-on: ubuntu-latest

    steps:
      - name: Checkout Repository
        uses: actions/checkout@v7

      - name: Set up Docker Buildx
        uses: docker/setup-buildx-action@v4

      - name: Build Image (no push)
        uses: docker/build-push-action@v7
        with:
          context: .
          file: apps/api/Dockerfile
          target: prod
          push: false
          cache-from: type=gha,scope=api-check
          cache-to: type=gha,mode=max,scope=api-check
```

- [ ] **Step 2: `batch-ci.yml` 교체**

```yaml
name: Batch CI

on:
  pull_request:
    branches:
      - main
      - dev
    paths:
      - 'apps/batch/**'
      - 'package.json'
      - 'pnpm-lock.yaml'
      - 'pnpm-workspace.yaml'
      - '.dockerignore'
      - '.github/workflows/batch-ci.yml'

  workflow_call:

  workflow_dispatch:

permissions:
  contents: read

concurrency:
  group: batch-ci-${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true

jobs:
  verify:
    name: Lint, Test and Build
    runs-on: ubuntu-latest

    steps:
      - name: Checkout Repository
        uses: actions/checkout@v7

      - name: Set up pnpm
        uses: pnpm/action-setup@v6
        with:
          package_json_file: package.json

      - name: Set up Node.js
        uses: actions/setup-node@v7
        with:
          node-version: 24
          cache: pnpm
          cache-dependency-path: pnpm-lock.yaml

      - name: Install Dependencies
        run: pnpm install --frozen-lockfile --filter @connectgnu/batch...

      - name: Run Lint
        run: pnpm --filter @connectgnu/batch lint:check

      - name: Run Knip
        run: pnpm --filter @connectgnu/batch knip

      - name: Run Tests
        run: pnpm --filter @connectgnu/batch test

      - name: Build
        run: pnpm --filter @connectgnu/batch build

  # CD가 이 workflow를 재사용할 때는 github.event_name이 push이므로 건너뛴다.
  docker-build:
    name: Docker Build Check
    if: github.event_name == 'pull_request'
    runs-on: ubuntu-latest

    steps:
      - name: Checkout Repository
        uses: actions/checkout@v7

      - name: Set up Docker Buildx
        uses: docker/setup-buildx-action@v4

      - name: Build Image (no push)
        uses: docker/build-push-action@v7
        with:
          context: .
          file: apps/batch/Dockerfile
          target: prod
          push: false
          cache-from: type=gha,scope=batch-check
          cache-to: type=gha,mode=max,scope=batch-check
```

- [ ] **Step 3: `admin-ci.yml` 교체**

```yaml
name: Admin CI

on:
  pull_request:
    branches:
      - main
      - dev
    paths:
      - 'apps/admin/**'
      - 'package.json'
      - 'pnpm-lock.yaml'
      - 'pnpm-workspace.yaml'
      - '.github/workflows/admin-ci.yml'

  workflow_call:

  workflow_dispatch:

permissions:
  contents: read

concurrency:
  group: admin-ci-${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true

jobs:
  verify:
    name: Test, Typecheck and Build
    runs-on: ubuntu-latest

    steps:
      - name: Checkout Repository
        uses: actions/checkout@v7

      - name: Set up pnpm
        uses: pnpm/action-setup@v6
        with:
          package_json_file: package.json

      - name: Set up Node.js
        uses: actions/setup-node@v7
        with:
          node-version: 24
          cache: pnpm
          cache-dependency-path: pnpm-lock.yaml

      - name: Install Dependencies
        run: pnpm install --frozen-lockfile --filter @connectgnu/admin...

      - name: Run Tests
        run: pnpm --filter @connectgnu/admin test

      - name: Typecheck
        run: pnpm --filter @connectgnu/admin typecheck

      - name: Build
        run: pnpm --filter @connectgnu/admin build
```

- [ ] **Step 4: 문법과 규칙 검증 (Review Focus 5)**

```bash
cd /Users/dongho/Desktop/Github/Server-Node
actionlint .github/workflows/api-ci.yml .github/workflows/batch-ci.yml .github/workflows/admin-ci.yml && echo "actionlint OK"
for f in api-ci batch-ci admin-ci; do
  for key in "'pnpm-lock.yaml'" "'pnpm-workspace.yaml'" "'package.json'"; do
    grep -q -- "- $key" .github/workflows/$f.yml || echo "MISSING $key in $f"
  done
done
grep -n "name: Lint, Test and Build\|name: Test, Typecheck and Build" .github/workflows/*-ci.yml
grep -rn "services/api\|working-directory" .github/workflows/*-ci.yml || echo "no stale refs in CI"
```

Expected: `actionlint OK`, `MISSING` 줄 없음, job 이름 3개가 그대로 출력됨, `no stale refs in CI`.

- [ ] **Step 5: CI 명령을 로컬에서 재현**

workflow가 쓰는 명령이 루트에서 실제로 동작하는지 확인한다. (CI와 같은 새 클론 환경에 가깝게 `node_modules` 없이 설치)

```bash
cd /Users/dongho/Desktop/Github/Server-Node
rm -rf node_modules apps/*/node_modules
pnpm install --frozen-lockfile --filter @connectgnu/api...
pnpm --filter @connectgnu/api lint:check && pnpm --filter @connectgnu/api knip && pnpm --filter @connectgnu/api test && pnpm --filter @connectgnu/api build && echo "api CI steps OK"
pnpm install --frozen-lockfile --filter @connectgnu/batch...
pnpm --filter @connectgnu/batch lint:check && pnpm --filter @connectgnu/batch knip && pnpm --filter @connectgnu/batch test && pnpm --filter @connectgnu/batch build && echo "batch CI steps OK"
pnpm install --frozen-lockfile --filter @connectgnu/admin...
pnpm --filter @connectgnu/admin test && pnpm --filter @connectgnu/admin typecheck && pnpm --filter @connectgnu/admin build && echo "admin CI steps OK"
pnpm install --frozen-lockfile
```

Expected: 세 `... CI steps OK`. 필터 설치(`--filter ...`)에서 다른 앱의 의존성이 빠져도 해당 앱 명령이 성공해야 한다. 마지막 줄로 전체 설치 상태를 복구한다.

- [ ] **Step 6: 커밋**

```bash
cd /Users/dongho/Desktop/Github/Server-Node
git add -A
git commit -m "👷 ci: CI를 workspace 경로로 변경하고 Docker 빌드 검증 추가" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 6: CD workflow 수정과 서버 도착 경로 검증

**Files:**
- Modify: `.github/workflows/api-cd.yml`, `.github/workflows/batch-cd.yml`, `.github/workflows/admin-cd.yml`
- Unchanged (확인만): `.github/workflows/db-migrate.yml`

**Interfaces:**
- Consumes: Task 3의 Dockerfile 경로, Task 5의 CI workflow(재사용), Task 1의 `infra/` 구조
- Produces: 서버 `/opt/connectgnu/api`에 이동 전과 같은 위치로 도착하는 파일

- [ ] **Step 1: `api-cd.yml` 수정**

paths 블록. 기존:

```yaml
    paths:
      - 'services/api/app/src/**'
      - 'services/api/app/package.json'
      - 'services/api/app/pnpm-lock.yaml'
      - 'services/api/app/Dockerfile'
      - 'services/api/app/.dockerignore'
      - 'services/api/app/tsconfig*.json'
      - 'services/api/app/nest-cli.json'
      - 'services/api/docker-compose.yml'
      - 'services/api/nginx/**'
      - '.github/workflows/api-cd.yml'
```

변경:

```yaml
    paths:
      - 'apps/api/src/**'
      - 'apps/api/package.json'
      - 'apps/api/Dockerfile'
      - 'apps/api/tsconfig*.json'
      - 'apps/api/nest-cli.json'
      - 'package.json'
      - 'pnpm-lock.yaml'
      - 'pnpm-workspace.yaml'
      - '.dockerignore'
      - 'infra/docker-compose.yml'
      - 'infra/nginx/**'
      - '.github/workflows/api-cd.yml'
```

Docker 빌드. 기존:

```yaml
          context: services/api/app
          target: prod
```

변경:

```yaml
          context: .
          file: apps/api/Dockerfile
          target: prod
```

scp. 기존:

```yaml
          source: services/api/docker-compose.yml,services/api/nginx/prod.conf
          target: ${{ env.DEPLOY_DIR }}
          strip_components: 2
```

변경:

```yaml
          source: infra/docker-compose.yml,infra/nginx/prod.conf
          target: ${{ env.DEPLOY_DIR }}
          strip_components: 1
```

- [ ] **Step 2: `batch-cd.yml` 수정**

paths 블록. 기존:

```yaml
    paths:
      - 'services/api/batch/src/**'
      - 'services/api/batch/package.json'
      - 'services/api/batch/pnpm-lock.yaml'
      - 'services/api/batch/Dockerfile'
      - 'services/api/batch/.dockerignore'
      - 'services/api/batch/tsconfig*.json'
      - 'services/api/batch/nest-cli.json'
      - 'services/api/docker-compose.yml'
      - '.github/workflows/batch-cd.yml'
```

변경:

```yaml
    paths:
      - 'apps/batch/src/**'
      - 'apps/batch/package.json'
      - 'apps/batch/Dockerfile'
      - 'apps/batch/tsconfig*.json'
      - 'apps/batch/nest-cli.json'
      - 'package.json'
      - 'pnpm-lock.yaml'
      - 'pnpm-workspace.yaml'
      - '.dockerignore'
      - 'infra/docker-compose.yml'
      - '.github/workflows/batch-cd.yml'
```

Docker 빌드. 기존:

```yaml
          context: services/api/batch
          target: prod
```

변경:

```yaml
          context: .
          file: apps/batch/Dockerfile
          target: prod
```

scp. 기존:

```yaml
          source: services/api/docker-compose.yml
          target: ${{ env.DEPLOY_DIR }}
          strip_components: 2
```

변경:

```yaml
          source: infra/docker-compose.yml
          target: ${{ env.DEPLOY_DIR }}
          strip_components: 1
```

- [ ] **Step 3: `admin-cd.yml` 수정**

paths 블록. 기존:

```yaml
    paths:
      - 'admin/**'
      - '.github/workflows/admin-cd.yml'
      - '.github/workflows/admin-ci.yml'
```

변경:

```yaml
    paths:
      - 'apps/admin/**'
      - 'package.json'
      - 'pnpm-lock.yaml'
      - 'pnpm-workspace.yaml'
      - '.github/workflows/admin-cd.yml'
      - '.github/workflows/admin-ci.yml'
```

pnpm, Node, 빌드. 기존:

```yaml
        with:
          package_json_file: admin/package.json
```

변경:

```yaml
        with:
          package_json_file: package.json
```

기존:

```yaml
          cache-dependency-path: admin/pnpm-lock.yaml

      - name: Build
        working-directory: admin
        run: |
          pnpm install --frozen-lockfile
          pnpm build
```

변경:

```yaml
          cache-dependency-path: pnpm-lock.yaml

      - name: Build
        run: |
          pnpm install --frozen-lockfile --filter @connectgnu/admin...
          pnpm --filter @connectgnu/admin build
```

scp 두 곳. 기존:

```yaml
          source: admin/dist/*
          target: ${{ env.ADMIN_DIR }}/releases/${{ github.sha }}
          strip_components: 2
```

변경:

```yaml
          source: apps/admin/dist/*
          target: ${{ env.ADMIN_DIR }}/releases/${{ github.sha }}
          strip_components: 3
```

기존:

```yaml
          source: admin/scripts/activate-release.sh
          target: ${{ env.ADMIN_DIR }}
          strip_components: 2
```

변경:

```yaml
          source: apps/admin/scripts/activate-release.sh
          target: ${{ env.ADMIN_DIR }}
          strip_components: 3
```

- [ ] **Step 4: 문법과 잔여 옛 경로 검증**

```bash
cd /Users/dongho/Desktop/Github/Server-Node
actionlint .github/workflows/*.yml && echo "actionlint OK (all workflows)"
grep -rnE "services/api|admin/(dist|scripts|package|pnpm)|working-directory" .github/workflows || echo "no stale refs in workflows"
git diff --stat HEAD -- .github/workflows/db-migrate.yml
for f in api-cd batch-cd admin-cd; do
  for key in "'pnpm-lock.yaml'" "'pnpm-workspace.yaml'" "'package.json'"; do
    grep -q -- "- $key" .github/workflows/$f.yml || echo "MISSING $key in $f"
  done
done
```

Expected: `actionlint OK (all workflows)`, `no stale refs in workflows`, `db-migrate.yml`의 diff 없음, `MISSING` 줄 없음.

- [ ] **Step 5: 서버 도착 경로 비교 (Review Focus 4)**

scp-action은 `strip_components`만큼 경로 앞부분을 제거한 상대 경로를 `target` 아래에 둔다. 이동 전 소스(커밋 `HEAD~4` 이전의 워크플로 값)와 새 값으로 각각 계산해 비교한다.

```bash
cd /Users/dongho/Desktop/Github/Server-Node
dest() { # $1="경로:strip"
  p=${1%%:*}; n=${1##*:}
  echo "$p" | cut -d/ -f$((n+1))-
}
echo "== compose/nginx/api"
diff <(for s in "services/api/docker-compose.yml:2" "services/api/nginx/prod.conf:2"; do dest "$s"; done) \
     <(for s in "infra/docker-compose.yml:1" "infra/nginx/prod.conf:1"; do dest "$s"; done) && echo "api scp dest IDENTICAL"
echo "== batch compose"
diff <(dest "services/api/docker-compose.yml:2") <(dest "infra/docker-compose.yml:1") && echo "batch scp dest IDENTICAL"
echo "== admin (glob 아래 대표 파일)"
diff <(for s in "admin/dist/index.html:2" "admin/dist/assets/app.js:2" "admin/scripts/activate-release.sh:2"; do dest "$s"; done) \
     <(for s in "apps/admin/dist/index.html:3" "apps/admin/dist/assets/app.js:3" "apps/admin/scripts/activate-release.sh:3"; do dest "$s"; done) && echo "admin scp dest IDENTICAL"
```

Expected: 세 줄 모두 `... IDENTICAL`.

- [ ] **Step 6: 커밋**

```bash
cd /Users/dongho/Desktop/Github/Server-Node
git add -A
git commit -m "👷 ci: CD 경로와 Docker 빌드 context를 workspace 구조로 변경" -m "서버에 복사되는 파일 위치는 그대로 유지하도록 scp strip_components를 조정한다" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 7: 문서 갱신과 옛 경로 전수 점검

**Files:**
- Modify: `README.md`, `apps/admin/README.md`
- Check: 저장소 전체의 옛 경로 참조

**Interfaces:**
- Consumes: 최종 구조와 루트 스크립트(`test`, `db:*`)

- [ ] **Step 1: `README.md`의 저장소 구조 표 교체**

기존:

```markdown
| [`services/api/app`](./services/api/app) | 챗봇·어드민 API 서버 (NestJS) | 운영 중 |
| [`services/api/batch`](./services/api/batch) | 교내 데이터 수집 배치 (NestJS Scheduler) | 운영 중 |
| [`services/api/nginx`](./services/api/nginx) | 리버스 프록시 설정 | 운영 중 |
| [`admin`](./admin) | 수집 상태 확인용 어드민 웹 (React, Vite) | 운영 중 |
| [`supabase`](./supabase) | DB 마이그레이션과 시드 | 운영 중 |
| [`mobile`](./mobile) | 모바일 앱 (Expo) | 잠정 중단 |
```

변경(삭제된 `mobile` 행도 함께 정리):

```markdown
| [`apps/api`](./apps/api) | 챗봇·어드민 API 서버 (NestJS) | 운영 중 |
| [`apps/batch`](./apps/batch) | 교내 데이터 수집 배치 (NestJS Scheduler) | 운영 중 |
| [`apps/admin`](./apps/admin) | 수집 상태 확인용 어드민 웹 (React, Vite) | 운영 중 |
| [`infra`](./infra) | 서버 배포 설정 (Docker Compose, Nginx) | 운영 중 |
| [`supabase`](./supabase) | DB 마이그레이션과 시드 | 운영 중 |
```

- [ ] **Step 2: `README.md`의 시작하기 블록 교체 (Review Focus 6)**

기존:

````markdown
```bash
pnpm install                      # 루트 (husky, lint-staged)

# API 서버
cd services/api/app
pnpm install
pnpm db:start                     # 로컬 Supabase(PostgreSQL) 실행
pnpm start:dev

# 어드민 웹은 admin/README.md 참고
```

```bash
pnpm test                         # 루트에서 API · 모바일 · 어드민 테스트 실행
```
````

변경:

````markdown
```bash
pnpm install                      # 루트에서 한 번만 (모든 앱 의존성, husky)

pnpm db:start                     # 로컬 Supabase(PostgreSQL) 실행

# API 서버: 환경 변수는 apps/api/.env 에 둔다 (실행 위치 기준으로 읽는다)
cd apps/api
pnpm start:dev

# 어드민 웹은 apps/admin/README.md 참고
```

```bash
pnpm test                         # 루트에서 API · 배치 · 어드민 테스트 실행
```

Docker로 개발 환경을 띄울 때는 `infra/.env.example`을 복사해 `infra/.env.local`을 만든 뒤 `docker compose -f infra/docker-compose.dev.yml up`을 실행한다.
````

- [ ] **Step 3: `apps/admin/README.md` 경로 수정**

`cd admin` → `cd apps/admin`, `# 로컬 (services/api/app에서 pnpm build 뒤에)` → `# 로컬 (apps/api에서 pnpm build 뒤에)`. 실행 블록 앞의 `pnpm install`은 루트에서 한 번 하므로 주석을 보강한다.

```bash
cd /Users/dongho/Desktop/Github/Server-Node
sed -i '' 's|^cd admin$|cd apps/admin|; s|services/api/app에서|apps/api에서|' apps/admin/README.md
sed -n 6,12p apps/admin/README.md
```

`apps/admin/README.md`의 실행 블록에 `pnpm install` 줄이 있으면 `pnpm install                   # 이미 루트에서 했다면 생략 가능`로 바꾼다.

- [ ] **Step 4: 옛 경로 전수 점검**

```bash
cd /Users/dongho/Desktop/Github/Server-Node
grep -rnE "services/api|cd admin|(^|[^a-z/-])admin/(src|dist|scripts|package)|connectgnu-node|mobile" \
  --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=superpowers --exclude-dir=dist \
  --exclude=pnpm-lock.yaml . || echo "no stale refs"
cat .husky/pre-commit; ls lint-staged.config.js 2>&1 | head -1
```

Expected: `no stale refs`. (`docs/superpowers/`의 과거 스펙과 계획은 이력이므로 제외한다. `mobile`이 `docs/*.md`의 기능 설명에 남아 있다면 이번 범위 밖이므로 수정하지 않고 보고만 한다.) `.husky/pre-commit`은 `pnpm lint-staged`를 호출하고 루트에는 설정 파일이 없지만 각 앱 `package.json`의 `lint-staged` 키로 동작한다는 점을 Task 2, 6의 커밋 성공으로 이미 확인했다. 이 구조는 이번 범위 밖이므로 수정하지 않는다.

- [ ] **Step 5: 커밋**

```bash
cd /Users/dongho/Desktop/Github/Server-Node
git add -A
git commit -m "📝 docs: README를 apps/, infra/ 구조와 새 실행 방법으로 갱신" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 8: 최종 검증과 보고

**Files:** 없음 (검증과 보고만)

**Interfaces:**
- Consumes: 모든 이전 Task의 결과와 `$BASE`

- [ ] **Step 1: 깨끗한 상태에서 전체 재현**

```bash
cd /Users/dongho/Desktop/Github/Server-Node
git status --short | head
rm -rf node_modules apps/*/node_modules
pnpm install --frozen-lockfile
pnpm test 2>&1 | tail -15
for f in api batch; do pnpm --filter @connectgnu/$f build >/dev/null 2>&1 && echo "$f build OK"; done
pnpm --filter @connectgnu/admin build >/dev/null 2>&1 && echo "admin build OK"
```

Expected: 작업 트리가 깨끗하고, 설치와 테스트와 빌드가 모두 성공한다.

- [ ] **Step 2: 이동 전후 최종 비교표 작성**

```bash
BASE=/private/tmp/claude-501/s/654656308385/scratchpad/baseline
echo "== test counts (before)"; cat "$BASE/test-counts.txt"
echo "== lockfiles"; find . -name pnpm-lock.yaml -not -path '*/node_modules/*'
echo "== images"; docker images --format '{{.Repository}}:{{.Tag}}  {{.Size}}' | grep -E '^(baseline|after)/'
echo "== top-level"; ls -A | grep -vE '^(\.git|node_modules|dist|coverage|\.DS_Store)$'
git log --oneline dev..HEAD
git diff --stat dev..HEAD | tail -3
```

Expected: 락 파일은 루트 하나, 이미지 크기 비슷, 최상위가 `apps infra supabase docs .github ...` 구조, 커밋 8개 내외(문서, 이동, workspace, Docker, 개발 compose, CI, CD, README).

- [ ] **Step 3: 정리**

```bash
cd /Users/dongho/Desktop/Github/Server-Node
docker rmi baseline/api:prod baseline/batch:prod after/api:prod after/batch:prod after/api:arm64 after/api:dev 2>/dev/null
pnpm db:stop
```

Expected: 임시 이미지와 로컬 Supabase가 정리된다. (`$BASE`는 보고가 끝날 때까지 유지)

- [ ] **Step 4: 사용자에게 보고**

다음을 포함해 보고하고, **푸시와 PR 생성 여부는 사용자에게 묻는다.**

- Task별 검증 결과 요약(테스트 수 일치, 이미지 내용 일치, 헬스체크 일치, 서버 도착 경로 일치)
- Task 0에서 발견한 이동 전부터의 실패 항목(있다면)
- Task 2 Step 6의 직접 의존성 차이와 Step 7의 transitive 변화 목록 요약
- 머지 후 확인 사항: 첫 `main` 배포에서 api, batch, admin CD 실행 결과와 서버 상태를 직접 확인, 문제 시 `${github.sha}` 이미지 태그로 롤백
- 개발자 안내: `.env`, `.env.local`을 새 위치로 옮겨야 함 (`apps/api/.env`, `infra/.env.local`)

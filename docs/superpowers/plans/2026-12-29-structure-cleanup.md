# 폴더 구조 정리와 공통 설정 추출 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `libs/config`(tsconfig 기반, eslint, prettier 공통 설정)와 `libs/logger`(공통 로거)를 만들고, eslint 9와 prettier 3으로 api와 batch를 통일하며, batch의 `domain/`, `type/` 폴더를 평탄화한다. 동작은 바뀌지 않는다.

**Architecture:** 커밋을 작게 나눠 각 커밋이 lint, knip, test, build를 통과하게 한다. 포맷 변경은 구조 변경과 섞지 않는다. 공통 패키지는 빌드 단계가 필요 없게 만든다(설정 파일 패키지와 plain JS 로거). 그래야 `.github`를 수정하지 않고도 CI 순서(`install → lint:check → knip → test → build`)가 그대로 동작한다.

**Tech Stack:** pnpm 9.9.0 workspace + catalog, NestJS 11, eslint 9(flat config) + typescript-eslint 8, prettier 3, jest 30, Docker(node:24.22.1-slim)

**Spec:** `docs/superpowers/specs/2026-12-29-structure-cleanup-design.md`

## Global Constraints

- 브랜치: `refactor/structure-cleanup` (PR #125 브랜치 위에서 분기). push와 PR 생성은 계획 범위 밖이며 마지막에 사용자에게 확인한다. #125가 머지되면 `dev` 기준으로 리베이스한다.
- 변경 금지: `.github/` 아래 모든 파일, `supabase/`, 엔티티의 컬럼 정의, `apps/admin`, `infra/`의 `.env` 파일(`infra/.env.local`, 루트 `.env`는 읽지도 않는다)
- 통일하지 않는다: 두 앱의 tsconfig `module`, `target`, `strictNullChecks`, `forceConsistentCasingInFileNames`, `isolatedModules`, `esModuleInterop`(동작과 컴파일 결과가 바뀐다)
- 도구 버전(catalog): `eslint ^9.18.0`, `@eslint/js ^9.18.0`, `typescript-eslint ^8.20.0`, `eslint-plugin-prettier ^5.2.2`, `eslint-config-prettier ^10.0.1`, `globals ^16.0.0`, `prettier ^3.4.2`
- 기준선(수정 전): api 테스트 167개, batch 87개, admin 126개. 수치가 다르면 Task 1에서 측정한 값이 기준이다.
- 로거 서비스 이름은 `connect-gnu`(api), `connect-gnu-batch`(batch)를 유지한다.
- Docker 데몬이 꺼져 있으면 **사용자에게 켜 달라고 요청하고 중단한다.** Docker Desktop을 재시작하지 않는다(재시작은 사용자의 기존 컨테이너와 이미지를 지운 전력이 있다). 내가 만든 Docker 리소스는 이름 접두사 `structure-`로 통일하고 마지막에 내가 만든 것만 지운다.
- 임시 산출물은 `SCRATCH=/private/tmp/claude-501/s/654656308385/scratchpad/structure`에 둔다. 저장소에 커밋하지 않는다.
- 커밋 메시지 끝에 `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`를 붙인다. 메시지는 기존 이모지 규칙(⬆️ deps, 🔧 chore, ♻️ refactor, 🎨 style, ✅ test)을 따른다.
- 모든 명령은 절대 경로를 쓴다(셸의 현재 디렉터리가 호출 사이에 바뀐다). zsh에서 `--include=*.ts` 같은 글롭은 따옴표로 감싼다.

## Review Focus

1. **로거 출력이 전후로 같은가:** 서비스 이름, 레벨(`debug`, `verbose`까지 출력), 줄 형식. `ConfigService` 의존을 없앤 변경이 출력에 영향이 없어야 한다. (Task 1 샘플과 Task 5, 7의 비교)
2. **로거가 prod 이미지에 들어가는가:** `pnpm deploy --prod`가 workspace 의존성(`@connectgnu/logger`)을 복사하는지. 빠지면 컨테이너가 기동하지 못한다. (Task 5와 7의 이미지 기동)
3. **CI 순서가 빈 체크아웃에서 통과하는가:** 빌드 산출물 없이 `install → lint:check → knip → test → build`가 돌아야 한다. `libs/`에 빌드 단계가 숨어 있으면 CI에서만 깨진다. (Task 7의 clean worktree)
4. **api의 lint 규칙 수준이 조용히 낮아지지 않았는가:** eslint 9로 옮기며 규칙을 끄거나 `warn`으로 낮춘 것은 모두 사유와 함께 원장에 기록하고 사용자에게 알린다. (Task 4)
5. **batch 이동 후 import 누락, 엔티티 등록 누락:** `batch.module.ts`가 엔티티를 명시적으로 import해 `TypeOrmModule.forFeature`에 등록하므로, 이동 후 빌드와 테스트 수(87)가 같아야 하고 이미지 기동 시 `EntityMetadataNotFoundError`가 없어야 한다. (Task 6, 7)

---

### Task 1: 기준선 수집 (저장소 변경 없음)

**Files:**
- Create (scratch only): `/private/tmp/claude-501/s/654656308385/scratchpad/structure/logger-sample.js`, `/private/tmp/claude-501/s/654656308385/scratchpad/structure/baseline/*`
- 저장소 파일은 수정하지 않는다.

**Interfaces:**
- Produces: `/private/tmp/claude-501/s/654656308385/scratchpad/structure/baseline/{api,batch}-{lint_check,knip,test,build}.log`, 테스트 수, `/private/tmp/claude-501/s/654656308385/scratchpad/structure/logger-before.{api,batch}.txt`(로거 출력 샘플), `/private/tmp/claude-501/s/654656308385/scratchpad/structure/baseline/image-{api,batch}.before.txt`

- [ ] **Step 1: 환경 확인**

Run: `cd /Users/dongho/Desktop/Github/Server-Node && git branch --show-current && git status --porcelain | head -3 && docker info --format '{{.ServerVersion}}' && mkdir -p /private/tmp/claude-501/s/654656308385/scratchpad/structure/baseline`
Expected: `refactor/structure-cleanup`, 변경 없음, Docker 버전 출력. Docker가 꺼져 있으면 중단하고 사용자에게 알린다.

- [ ] **Step 2: 설치와 기준 검사**

Run:
```bash
cd /Users/dongho/Desktop/Github/Server-Node && B=/private/tmp/claude-501/s/654656308385/scratchpad/structure/baseline
pnpm install --frozen-lockfile --config.confirmModulesPurge=false 2>&1 | tail -2
for app in api batch; do for t in lint:check knip test build; do pnpm --filter @connectgnu/$app $t > $B/$app-${t//:/_}.log 2>&1; echo "$app $t exit=$?"; done; done
pnpm --filter @connectgnu/admin test > $B/admin-test.log 2>&1; echo "admin test exit=$?"
grep -hE "^Tests:|Tests  " $B/api-test.log $B/batch-test.log $B/admin-test.log
```
Expected: 9개 모두 `exit=0`, `Tests: 167 passed`(api), `Tests: 87 passed`(batch), `Tests  126 passed`(admin).

- [ ] **Step 3: prettier 변경 규모 측정 기록**

Run:
```bash
cd /Users/dongho/Desktop/Github/Server-Node/apps/batch && echo "batch files to reformat with root config: $(npx prettier --config ../../.prettierrc --list-different $(git ls-files 'src/**/*.ts') | wc -l) / $(git ls-files 'src/**/*.ts' | wc -l)"
```
Expected: `30 / 56`(스펙의 측정값). 다르면 원장에 기록하고 계속한다.

- [ ] **Step 4: 로거 출력 샘플 스크립트 작성과 "이전" 샘플 저장**

`/private/tmp/claude-501/s/654656308385/scratchpad/structure/logger-sample.js` (사용법: `node logger-sample.js <api|batch> <before|after>`):
```js
'use strict';
const fs = require('fs');
const path = require('path');
const { createRequire } = require('module');

const [app, mode] = process.argv.slice(2);
const appDir = `/Users/dongho/Desktop/Github/Server-Node/apps/${app}`;
const OUT = '/private/tmp/claude-501/s/654656308385/scratchpad/structure';
const req = createRequire(path.join(appDir, 'package.json'));
req('reflect-metadata');
const { NestFactory } = req('@nestjs/core');
const { Module } = req('@nestjs/common');
const { ConfigModule } = req('@nestjs/config');
const { WINSTON_MODULE_NEST_PROVIDER } = req('nest-winston');
const appName = app === 'api' ? 'connect-gnu' : 'connect-gnu-batch';

let loggerModule;
if (mode === 'before') {
  // 빌드 산출물의 위치는 앱마다 다르므로 존재하는 쪽을 쓴다.
  const candidates = ['dist/infrastructure/logger/logger.module.js', 'dist/src/infrastructure/logger/logger.module.js'];
  const found = candidates.map(c => path.join(appDir, c)).find(p => fs.existsSync(p));
  if (!found) throw new Error('logger.module.js not found in dist; build first');
  loggerModule = req(found).LoggerModule;
} else {
  loggerModule = req('@connectgnu/logger').LoggerModule.forRoot({ appName });
}

class Root {}
Module({ imports: [ConfigModule.forRoot({ isGlobal: true }), loggerModule] })(Root);

(async () => {
  const ctx = await NestFactory.createApplicationContext(Root, { logger: false });
  const logger = ctx.get(WINSTON_MODULE_NEST_PROVIDER);
  const out = [];
  const original = process.stdout.write.bind(process.stdout);
  process.stdout.write = chunk => { out.push(String(chunk)); return true; };
  logger.log('hello', 'Ctx');
  logger.warn('careful', 'Ctx');
  logger.error('boom', 'trace-line', 'Ctx');
  logger.debug('dbg', 'Ctx');
  logger.verbose('verb', 'Ctx');
  await new Promise(r => setTimeout(r, 300));
  process.stdout.write = original;
  // 시각, pid 등 실행마다 다른 숫자는 N으로 바꿔 비교한다.
  const normalized = out.join('').replace(/\x1b\[[0-9;]*m/g, '').replace(/\d+/g, 'N');
  fs.writeFileSync(path.join(OUT, `logger-${mode}.${app}.txt`), normalized);
  console.log(`wrote logger-${mode}.${app}.txt (${normalized.split('\n').filter(Boolean).length} lines)`);
  await ctx.close();
})().catch(e => { console.error('SAMPLE FAILED', e); process.exit(1); });
```
Run:
```bash
S=/private/tmp/claude-501/s/654656308385/scratchpad/structure
node $S/logger-sample.js api before && node $S/logger-sample.js batch before
cat $S/logger-before.api.txt $S/logger-before.batch.txt
```
Expected: 각 `wrote ... (5 lines)`. 내용에 `[connect-gnu]`와 `[connect-gnu-batch]`, `LOG`, `WARN`, `ERROR`, `DEBUG`, `VERBOSE`가 보인다. 5줄이 아니거나 `SAMPLE FAILED`면 스크립트 오류이므로 원인을 읽고 고친다(예: dist 경로).

- [ ] **Step 5: 기준 Docker 이미지 파일 목록**

Run:
```bash
cd /Users/dongho/Desktop/Github/Server-Node && B=/private/tmp/claude-501/s/654656308385/scratchpad/structure/baseline
for app in api batch; do
  docker build -q -f apps/$app/Dockerfile --target prod -t structure-$app:before . > /dev/null 2>$B/docker-$app.err || { echo "build $app failed"; tail -5 $B/docker-$app.err; }
  docker run --rm --entrypoint sh structure-$app:before -c 'ls dist | head -50; ls node_modules | wc -l' > $B/image-$app.before.txt 2>&1
  docker image inspect structure-$app:before --format '{{.Size}}' >> $B/image-$app.before.txt
done
tail -3 $B/image-api.before.txt; git status --porcelain | head -3
```
Expected: 목록 저장됨, `git status`에 출력 없음.

---

### Task 2: batch를 루트 prettier 설정으로 재포맷 (포맷 전용 커밋)

**Files:**
- Delete: `apps/batch/.prettierrc`
- Modify: `apps/batch/src/**/*.ts` (포맷만, 약 30개)

**Interfaces:**
- Consumes: Task 1의 batch 테스트 수(87), 재포맷 대상 수
- Produces: batch가 루트 `.prettierrc`를 사용하는 상태. 이 커밋의 해시를 PR 설명에 적는다(`git blame --ignore-rev`용).

- [ ] **Step 1: 설정 제거와 재포맷**

Run:
```bash
cd /Users/dongho/Desktop/Github/Server-Node/apps/batch && git rm -q .prettierrc && npx prettier --find-config-path src/main.ts && npx prettier --write $(git ls-files 'src/**/*.ts') | grep -vc "unchanged"
git status --porcelain | wc -l; git diff --stat | tail -1
```
Expected: `--find-config-path`이 `../../.prettierrc`를 출력. 변경된 파일 수가 Task 1 Step 3의 값(30)과 같고, 설정 삭제 1개를 더해 `git status`는 31줄이다.

- [ ] **Step 2: 포맷 외 변경이 없는지 확인**

Run: `cd /Users/dongho/Desktop/Github/Server-Node/apps/batch && git diff -w --ignore-blank-lines --stat | tail -1; pnpm build 2>&1 | tail -3; pnpm test 2>&1 | grep -E "^Tests:"; pnpm lint:check > /dev/null 2>&1; echo lint=$?; pnpm knip > /dev/null 2>&1; echo knip=$?`
Expected: 빌드 오류 없음, `Tests: 87 passed, 87 total`, `lint=0`, `knip=0`. 린트가 포맷 규칙 때문에 실패하면 `pnpm lint`(`--fix`)로 같은 변경이 더 나오는지 보고, 나오면 그 변경도 같은 커밋에 포함한다(포맷 규칙에 의한 것만).

- [ ] **Step 3: Commit**

```bash
cd /Users/dongho/Desktop/Github/Server-Node && git add -A apps/batch && git commit -m "$(cat <<'EOF'
🎨 style: batch를 루트 prettier 설정으로 재포맷

공통 설정으로 통일하기 전에 포맷 변경만 따로 분리한다.
이후 구조 변경 diff에 포맷 변경이 섞이지 않는다.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
EOF
)" && git log --oneline -1
```
커밋 해시를 원장에 기록한다(PR 설명에 `.git-blame-ignore-revs`용으로 적는다).

---

### Task 3: `libs/config` 신설과 tsconfig, prettier 설정 공통화

**Files:**
- Create: `libs/config/package.json`, `libs/config/tsconfig.base.json`, `libs/config/prettier.json`
- Delete: `.prettierrc` (루트, 내용은 `libs/config/prettier.json`으로 이동)
- Modify: `package.json`(루트), `apps/api/package.json`, `apps/batch/package.json`, `apps/api/tsconfig.json`, `apps/batch/tsconfig.json`, `apps/api/Dockerfile`, `apps/batch/Dockerfile`, `pnpm-lock.yaml`

**Interfaces:**
- Produces: 패키지 `@connectgnu/config`, exports `./tsconfig.base.json`, `./prettier`. 이후 Task 4가 `./eslint`를 추가한다. 앱은 `devDependencies`에 `"@connectgnu/config": "workspace:*"`를 둔다.

- [ ] **Step 1: 패키지 파일 작성**

`libs/config/package.json`:
```json
{
  "name": "@connectgnu/config",
  "version": "0.0.1",
  "private": true,
  "description": "앱 공통 tsconfig, prettier, eslint 설정",
  "license": "UNLICENSED",
  "exports": {
    "./tsconfig.base.json": "./tsconfig.base.json",
    "./prettier": "./prettier.json",
    "./package.json": "./package.json"
  }
}
```
`libs/config/tsconfig.base.json` (두 앱이 실제로 같은 옵션만. `types`, `outDir`, `baseUrl`, `module`, `target`, `strictNullChecks`, `forceConsistentCasingInFileNames`, `isolatedModules`, `esModuleInterop`, `moduleResolution`, `resolvePackageJsonExports`, `strictPropertyInitialization`은 앱에 남긴다):
```json
{
  "compilerOptions": {
    "declaration": true,
    "removeComments": true,
    "emitDecoratorMetadata": true,
    "experimentalDecorators": true,
    "allowSyntheticDefaultImports": true,
    "sourceMap": true,
    "incremental": true,
    "skipLibCheck": true,
    "noImplicitAny": false,
    "strictBindCallApply": false,
    "noFallthroughCasesInSwitch": false
  }
}
```
`libs/config/prettier.json`은 현재 루트 `.prettierrc`와 **바이트 단위로 같게** 옮긴다: `git mv .prettierrc libs/config/prettier.json`.

- [ ] **Step 2: 앱 tsconfig를 base로 전환**

`apps/api/tsconfig.json`:
```json
{
  "extends": "@connectgnu/config/tsconfig.base.json",
  "compilerOptions": {
    "module": "commonjs",
    "target": "es2017",
    "outDir": "./dist",
    "baseUrl": "./",
    "strictNullChecks": false,
    "forceConsistentCasingInFileNames": false,
    "types": ["node", "jest"]
  }
}
```
`apps/batch/tsconfig.json`:
```json
{
  "extends": "@connectgnu/config/tsconfig.base.json",
  "compilerOptions": {
    "module": "nodenext",
    "moduleResolution": "nodenext",
    "resolvePackageJsonExports": true,
    "esModuleInterop": true,
    "isolatedModules": true,
    "target": "ES2023",
    "types": ["node", "jest"],
    "outDir": "./dist",
    "baseUrl": "./",
    "strictPropertyInitialization": false,
    "strictNullChecks": true,
    "forceConsistentCasingInFileNames": true
  }
}
```

- [ ] **Step 3: 의존성 연결과 prettier 참조**

Run:
```bash
cd /Users/dongho/Desktop/Github/Server-Node && node -e '
const fs=require("fs");
for (const f of ["package.json","apps/api/package.json","apps/batch/package.json"]) {
  const p=JSON.parse(fs.readFileSync(f,"utf8"));
  p.devDependencies=Object.assign({}, p.devDependencies, {"@connectgnu/config":"workspace:*"});
  p.devDependencies=Object.fromEntries(Object.entries(p.devDependencies).sort(([a],[b])=>a<b?-1:1));
  if (f==="package.json") p.prettier="@connectgnu/config/prettier";
  fs.writeFileSync(f,JSON.stringify(p,null,2)+"\n");
}'
git diff --stat | tail -4
pnpm install --config.confirmModulesPurge=false 2>&1 | tail -3
cd apps/api && npx prettier --find-config-path src/main.ts; cd ../batch && npx prettier --find-config-path src/main.ts
```
Expected: 두 경로 모두 `.../libs/config/prettier.json`(또는 루트 `package.json`)을 가리킨다. 가리키지 않거나 `Cannot find module`이면 다음 순서로 대응하고 `Ruling:`을 남긴다. (1) 루트 `.prettierrc`를 `"@connectgnu/config/prettier"` 문자열 한 줄로 두고 `package.json`의 `prettier` 키를 제거한다. (2) 그래도 안 되면 `libs/config/prettier.json`을 `prettier.mjs`(`export default {...}`)로 바꾸고 exports를 맞춘다.

- [ ] **Step 4: Dockerfile에 libs 반영**

두 Dockerfile 모두 manifests 단계의 `COPY apps/admin/package.json apps/admin/package.json` 다음 줄에 추가:
```dockerfile
COPY libs/config/package.json libs/config/package.json
```
그리고 앱 소스를 복사하는 모든 위치에서 `COPY apps/<app> apps/<app>` 다음 줄에 `COPY libs libs`를 추가한다(api: build, dev 스테이지 두 곳. batch: build 스테이지 한 곳). 락 파일이 모든 workspace를 기록하므로 `libs/*/package.json`이 install 전에 필요하다(Task 5에서 `libs/logger/package.json`도 같은 방식으로 추가한다).

- [ ] **Step 5: 검증**

Run:
```bash
cd /Users/dongho/Desktop/Github/Server-Node
for app in api batch; do for t in lint:check knip test build; do pnpm --filter @connectgnu/$app $t > /dev/null 2>&1; echo "$app $t exit=$?"; done; done
cd apps/api && npx prettier --check $(git ls-files 'src/**/*.ts') | tail -1
cd /Users/dongho/Desktop/Github/Server-Node && docker build -q -f apps/api/Dockerfile --target prod -t structure-api:t3 . >/dev/null && docker build -q -f apps/batch/Dockerfile --target prod -t structure-batch:t3 . >/dev/null && echo BUILD_OK
```
Expected: 8개 모두 `exit=0`, `All matched files use Prettier code style!`, `BUILD_OK`. knip이 `@connectgnu/config`를 미사용 또는 미등록 의존성으로 보고하면 앱의 `package.json`에 `"knip": {"ignoreDependencies": ["@connectgnu/config"]}`를 두고 사유와 함께 `Ruling:`을 남긴다(tsconfig `extends`와 prettier 참조는 knip이 추적하지 못한다).

- [ ] **Step 6: Commit**

```bash
cd /Users/dongho/Desktop/Github/Server-Node && git add -A . ':!apps/*/dist' && git commit -m "$(cat <<'EOF'
🔧 chore: libs/config로 tsconfig 기반과 prettier 설정을 공통화

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
EOF
)" && git status --porcelain | head -3; git log --oneline -1
```
(스테이징 전에 `git status`로 의도하지 않은 파일이 없는지 본다. 사용자 소유의 untracked 파일은 추가하지 않는다.)

---

### Task 4: eslint 9와 prettier 3 업그레이드와 공통 eslint 설정

**Files:**
- Create: `libs/config/eslint.mjs`, `apps/api/eslint.config.mjs`
- Delete: `apps/api/.eslintrc.js`
- Modify: `pnpm-workspace.yaml`(catalog), `libs/config/package.json`, `apps/api/package.json`, `apps/batch/package.json`, `apps/batch/eslint.config.mjs`, `pnpm-lock.yaml`, (필요 시) 위반을 고치는 api 소스

**Interfaces:**
- Consumes: Task 3의 `@connectgnu/config`
- Produces: `@connectgnu/config/eslint`가 `createConfig({ tsconfigRootDir, typeChecked, rules })`를 export. 앱은 `eslint.config.mjs`에서 이를 호출한다.

- [ ] **Step 1: catalog에 도구 버전 추가**

`pnpm-workspace.yaml`의 `catalog:`에 알파벳 순서로 추가한다.
```yaml
  '@eslint/js': ^9.18.0
  eslint: ^9.18.0
  eslint-config-prettier: ^10.0.1
  eslint-plugin-prettier: ^5.2.2
  globals: ^16.0.0
  prettier: ^3.4.2
  typescript-eslint: ^8.20.0
```

- [ ] **Step 2: 공통 eslint 설정 작성**

`libs/config/eslint.mjs` (batch의 현재 설정을 바탕으로 한다. api는 `typeChecked: false`로 현재 수준(`recommended`, 타입 정보 없는 규칙)을 유지한다):
```js
// @ts-check
import eslint from '@eslint/js';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * @param {{ tsconfigRootDir: string, typeChecked?: boolean, rules?: Record<string, unknown> }} options
 */
export function createConfig({ tsconfigRootDir, typeChecked = true, rules = {} }) {
  return tseslint.config(
    { ignores: ['eslint.config.mjs'] },
    eslint.configs.recommended,
    ...(typeChecked ? tseslint.configs.recommendedTypeChecked : tseslint.configs.recommended),
    eslintPluginPrettierRecommended,
    {
      languageOptions: {
        globals: { ...globals.node, ...globals.jest },
        sourceType: 'commonjs',
        parserOptions: typeChecked ? { projectService: true, tsconfigRootDir } : {},
      },
    },
    {
      rules: {
        '@typescript-eslint/no-explicit-any': 'off',
        ...(typeChecked
          ? {
              '@typescript-eslint/no-floating-promises': 'warn',
              '@typescript-eslint/no-unsafe-argument': 'warn',
            }
          : {}),
        'prettier/prettier': ['error', { endOfLine: 'auto' }],
        ...rules,
      },
    },
  );
}
```
`libs/config/package.json`을 수정한다. `exports`에 `"./eslint": "./eslint.mjs"`를 추가하고 다음을 넣는다.
```json
  "dependencies": {
    "@eslint/js": "catalog:",
    "eslint-config-prettier": "catalog:",
    "eslint-plugin-prettier": "catalog:",
    "globals": "catalog:",
    "typescript-eslint": "catalog:"
  },
  "devDependencies": {
    "eslint": "catalog:",
    "prettier": "catalog:"
  }
```
(`eslint`와 `prettier`는 플러그인의 peer를 만족시키기 위해 필요하다.)

- [ ] **Step 3: 앱 설정 교체**

`apps/batch/eslint.config.mjs`:
```js
// @ts-check
import { createConfig } from '@connectgnu/config/eslint';

export default createConfig({ tsconfigRootDir: import.meta.dirname });
```
`apps/api/eslint.config.mjs`:
```js
// @ts-check
import { createConfig } from '@connectgnu/config/eslint';

// api는 기존 규칙 수준(타입 정보를 쓰지 않는 recommended)을 유지한다.
export default createConfig({ tsconfigRootDir: import.meta.dirname, typeChecked: false });
```
`git rm apps/api/.eslintrc.js`. 두 앱의 `package.json`에서 직접 가진 `eslint`, `prettier`를 `"catalog:"`로 바꾸고, 더 이상 앱이 직접 쓰지 않는 `@eslint/js`, `eslint-config-prettier`, `eslint-plugin-prettier`, `globals`, `typescript-eslint`, `@typescript-eslint/eslint-plugin`, `@typescript-eslint/parser`를 제거한다(api의 `@typescript-eslint/*`는 7.18이므로 제거 대상이다).

- [ ] **Step 4: 설치와 오류 확인**

Run:
```bash
cd /Users/dongho/Desktop/Github/Server-Node && pnpm install --config.confirmModulesPurge=false 2>&1 | tail -15
for a in api batch; do echo == $a; pnpm --filter @connectgnu/$a ls eslint prettier typescript-eslint 2>&1 | grep -E "eslint|prettier"; done
```
Expected: 오류 없음. 두 앱 모두 `eslint 9.x`, `prettier 3.x`, `typescript-eslint 8.x`. 새로 생긴 peer 경고(typescript 5.9 지원 범위 등)는 내용을 읽고 `Ruling:`으로 기록한다.

- [ ] **Step 5: lint 실행과 위반 처리**

Run:
```bash
cd /Users/dongho/Desktop/Github/Server-Node
pnpm --filter @connectgnu/batch lint:check 2>&1 | tail -15; echo batch=$?
pnpm --filter @connectgnu/api lint:check > /private/tmp/claude-501/s/654656308385/scratchpad/structure/api-lint-t4.log 2>&1; echo api exit=$?; tail -25 /private/tmp/claude-501/s/654656308385/scratchpad/structure/api-lint-t4.log
```
Expected: batch는 통과(기존 설정과 같다). api는 새 typescript-eslint 8의 `recommended`가 더 엄격해진 규칙(예: `no-unused-vars`의 범위, `no-require-imports`, `no-unused-expressions`, `ban-ts-comment`) 때문에 위반이 나올 수 있다. 위반이 있으면 규칙별 개수를 센다(`grep -oE '@typescript-eslint/[a-z-]+|no-[a-z-]+' /private/tmp/claude-501/s/654656308385/scratchpad/structure/api-lint-t4.log | sort | uniq -c`). 처리 기준은 다음과 같다.
  - 코드가 명백히 잘못이고 수정이 기계적인 위반(미사용 변수 등)은 코드를 고친다.
  - 규칙이 새로 켜진 것이라 수정 범위가 크거나 동작 위험이 있으면 api의 `eslint.config.mjs`에서 해당 규칙만 `rules`로 `warn` 또는 `off`로 낮추고 주석으로 사유를 남긴다.
  - 규칙을 낮춘 모든 경우를 `Ruling: <규칙> <개수> — <사유>`로 원장에 기록하고 최종 보고에 포함한다(Review Focus 4).

- [ ] **Step 6: prettier 3 출력 차이 확인과 커밋 분리**

Run:
```bash
cd /Users/dongho/Desktop/Github/Server-Node
for a in api batch; do (cd apps/$a && echo "$a drift: $(npx prettier --list-different $(git ls-files 'src/**/*.ts') | wc -l)"); done
```
Expected: `api drift: 0`, `batch drift: 0`이 이상적이다(둘 다 설정을 명시했고 batch는 이미 prettier 3). api에 drift가 있으면 `npx prettier --write`로 정리하되 **Step 7의 설정 커밋과 분리한 별도 커밋**(`🎨 style: prettier 3 출력에 맞춰 api 재포맷`)으로 남기고 개수를 원장에 기록한다.

- [ ] **Step 7: 전체 검사와 Commit**

Run:
```bash
cd /Users/dongho/Desktop/Github/Server-Node
for app in api batch; do for t in lint:check knip test build; do pnpm --filter @connectgnu/$app $t > /dev/null 2>&1; echo "$app $t exit=$?"; done; done
git status --porcelain | head
```
Expected: 8개 모두 `exit=0`. 그 후:
```bash
git add -A . ':!apps/*/dist' && git commit -m "$(cat <<'EOF'
⬆️ deps: eslint 9, prettier 3으로 통일하고 eslint 설정을 libs/config로 공통화

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
EOF
)"
```
(api 소스 수정이 있으면 `♻️ refactor: eslint 9 규칙에 맞춰 api 코드 수정`으로 별도 커밋한다.)

---

### Task 5: `libs/logger` 추출 (TDD)

**Files:**
- Create: `libs/logger/package.json`, `libs/logger/src/index.js`, `libs/logger/src/index.d.ts`, `libs/logger/src/logger.module.spec.js`
- Delete: `apps/api/src/infrastructure/logger/logger.module.ts`, `apps/batch/src/infrastructure/logger/logger.module.ts`
- Modify: `apps/api/src/app.module.ts`, `apps/batch/src/batch/batch.module.ts`, `apps/api/package.json`, `apps/batch/package.json`, `apps/api/Dockerfile`, `apps/batch/Dockerfile`, `pnpm-lock.yaml`

**Interfaces:**
- Produces: `@connectgnu/logger`가 `LoggerModule`(클래스)과 `LoggerModule.forRoot(options: { appName: string }): DynamicModule`을 export. 빌드 단계가 없다(`main`은 `src/index.js`, `types`는 `src/index.d.ts`).

- [ ] **Step 1: 패키지 골격과 의존성**

`libs/logger/package.json`:
```json
{
  "name": "@connectgnu/logger",
  "version": "0.0.1",
  "private": true,
  "description": "앱 공통 winston 로거 모듈",
  "license": "UNLICENSED",
  "main": "src/index.js",
  "types": "src/index.d.ts",
  "files": ["src/index.js", "src/index.d.ts"],
  "scripts": {
    "test": "jest"
  },
  "peerDependencies": {
    "@nestjs/common": "catalog:",
    "nest-winston": "catalog:",
    "winston": "catalog:"
  },
  "devDependencies": {
    "@nestjs/common": "catalog:",
    "@nestjs/core": "catalog:",
    "jest": "catalog:",
    "nest-winston": "catalog:",
    "reflect-metadata": "catalog:",
    "rxjs": "catalog:",
    "winston": "catalog:"
  },
  "jest": {
    "testEnvironment": "node",
    "testRegex": ".*\\.spec\\.js$"
  }
}
```
(`peerDependencies`에 `catalog:`를 쓸 수 없으면 `"*"`로 쓰고 `Ruling:`을 남긴다.)
`pnpm install --config.confirmModulesPurge=false` 후 `ls libs/logger/node_modules/@nestjs`가 보여야 한다.

- [ ] **Step 2: 실패하는 테스트 작성**

`libs/logger/src/logger.module.spec.js`:
```js
'use strict';
require('reflect-metadata');
const { NestFactory } = require('@nestjs/core');
const { WINSTON_MODULE_NEST_PROVIDER } = require('nest-winston');
const { LoggerModule } = require('./index');

describe('LoggerModule.forRoot', () => {
  let app;
  let lines;

  beforeEach(() => {
    lines = [];
    // winston Console transport는 jest 환경에서 console.log로 출력한다.
    jest.spyOn(console, 'log').mockImplementation(message => {
      lines.push(String(message));
    });
  });

  afterEach(async () => {
    await app?.close();
    jest.restoreAllMocks();
  });

  async function boot(appName) {
    app = await NestFactory.createApplicationContext(LoggerModule.forRoot({ appName }), {
      logger: false,
    });
    return app.get(WINSTON_MODULE_NEST_PROVIDER);
  }

  it('주어진 appName을 로그 접두로 쓴다', async () => {
    const logger = await boot('connect-gnu-batch');
    logger.log('hello', 'Ctx');
    const output = lines.join('\n');
    expect(output).toContain('[connect-gnu-batch]');
    expect(output).toContain('hello');
  });

  it('appName이 다르면 접두도 다르다', async () => {
    const logger = await boot('connect-gnu');
    logger.log('hello', 'Ctx');
    const output = lines.join('\n');
    expect(output).toContain('[connect-gnu]');
    expect(output).not.toContain('connect-gnu-batch');
  });

  it('silly 레벨까지 출력한다(debug, verbose 포함)', async () => {
    const logger = await boot('connect-gnu');
    logger.debug('dbg-message', 'Ctx');
    logger.verbose('verb-message', 'Ctx');
    const output = lines.join('\n');
    expect(output).toContain('dbg-message');
    expect(output).toContain('verb-message');
  });
});
```
(이 테스트가 깨뜨릴 수 있는 프로덕션 변경: `appName`을 무시하고 상수를 쓰거나, 레벨을 `info`로 올리는 변경.)

- [ ] **Step 3: 실패 확인 (RED)**

Run: `cd /Users/dongho/Desktop/Github/Server-Node/libs/logger && pnpm test 2>&1 | tail -15`
Expected: FAIL — `Cannot find module './index'`. 다른 이유(예: `@nestjs/core` 해석 실패)로 실패하면 Step 1의 의존성을 고친다.

- [ ] **Step 4: 구현 (GREEN)**

`libs/logger/src/index.js`:
```js
'use strict';
const { utilities, WinstonModule } = require('nest-winston');
const winston = require('winston');

/**
 * 앱 공통 로거. 동적 모듈이라 @Module 데코레이터가 필요 없고, 따라서 빌드 단계도 필요 없다.
 * 레벨은 환경과 관계없이 silly다(기존 두 앱의 동작 그대로).
 */
class LoggerModule {
  static forRoot({ appName }) {
    return {
      module: LoggerModule,
      imports: [
        WinstonModule.forRoot({
          transports: [
            new winston.transports.Console({
              level: 'silly',
              format: winston.format.combine(
                winston.format.timestamp(),
                utilities.format.nestLike(appName, { prettyPrint: true }),
              ),
            }),
          ],
        }),
      ],
    };
  }
}

module.exports = { LoggerModule };
```
`libs/logger/src/index.d.ts`:
```ts
import { DynamicModule } from '@nestjs/common';

export interface LoggerModuleOptions {
  /** 로그 접두에 쓰이는 앱 이름 (예: 'connect-gnu') */
  appName: string;
}

export declare class LoggerModule {
  static forRoot(options: LoggerModuleOptions): DynamicModule;
}
```
Run: `cd /Users/dongho/Desktop/Github/Server-Node/libs/logger && pnpm test 2>&1 | tail -12`
Expected: `Tests: 3 passed, 3 total`. `console.log` 스파이로 출력이 잡히지 않아 실패하면(환경에 따라 winston이 `process.stdout`으로 쓸 수 있다) 스파이를 `process.stdout.write`로 바꾸고 `Ruling:`을 남긴다. 테스트의 의도는 바꾸지 않는다.

- [ ] **Step 5: 앱 연결과 기존 모듈 삭제**

앱 `package.json`의 `dependencies`에 `"@connectgnu/logger": "workspace:*"`를 추가한다(정렬 유지). `apps/api/src/app.module.ts`:
```ts
import { LoggerModule } from '@connectgnu/logger';
...
    LoggerModule.forRoot({ appName: 'connect-gnu' }),
```
(기존 `LoggerModule,` 항목을 교체하고 기존 import 줄 `src/infrastructure/logger/logger.module`은 삭제.) `apps/batch/src/batch/batch.module.ts`도 같게 `LoggerModule.forRoot({ appName: 'connect-gnu-batch' })`로 바꾸고 `../infrastructure/logger/logger.module` import를 삭제한다. 그다음:
```bash
cd /Users/dongho/Desktop/Github/Server-Node && git rm -rq apps/api/src/infrastructure/logger apps/batch/src/infrastructure/logger
ls apps/batch/src/infrastructure 2>&1 | head -2
pnpm install --config.confirmModulesPurge=false 2>&1 | tail -3
```
Expected: `apps/batch/src/infrastructure`가 비어 사라진다(남아 있으면 삭제). `import ... from '@connectgnu/logger'`를 타입 검사하려면 앱 `tsconfig`가 `libs/logger/src/index.d.ts`를 `node_modules/@connectgnu/logger` 심볼릭 링크로 해석해야 한다.

- [ ] **Step 6: Dockerfile에 logger 반영**

두 Dockerfile의 manifests 단계에 `COPY libs/logger/package.json libs/logger/package.json`를 `libs/config` 줄 다음에 추가한다. (`COPY libs libs`는 Task 3에서 넣었다.)

- [ ] **Step 7: 검사와 출력 비교**

Run:
```bash
cd /Users/dongho/Desktop/Github/Server-Node && S=/private/tmp/claude-501/s/654656308385/scratchpad/structure
for app in api batch; do for t in lint:check knip test build; do pnpm --filter @connectgnu/$app $t > /dev/null 2>&1; echo "$app $t exit=$?"; done; done
pnpm --filter @connectgnu/logger test 2>&1 | grep -E "^Tests:"
node $S/logger-sample.js api after && node $S/logger-sample.js batch after
for app in api batch; do diff $S/logger-before.$app.txt $S/logger-after.$app.txt && echo "$app logger output identical"; done
```
Expected: 8개 `exit=0`, 로거 `Tests: 3 passed`, 두 앱 모두 `logger output identical`. knip이 `libs/logger`의 `devDependencies`나 `@connectgnu/logger`를 문제 삼으면 원인을 읽고 최소로 처리해 `Ruling:`을 남긴다. 출력이 다르면 차이를 읽는다(서비스 이름, 레벨, 줄 형식). 개선하려 하지 말고 이전 출력과 같게 맞춘다.

- [ ] **Step 8: 이미지 빌드와 기동 확인**

Run:
```bash
cd /Users/dongho/Desktop/Github/Server-Node
docker build -q -f apps/api/Dockerfile --target prod -t structure-api:t5 . >/dev/null && docker build -q -f apps/batch/Dockerfile --target prod -t structure-batch:t5 . >/dev/null && echo BUILD_OK
for app in api batch; do docker run --rm --entrypoint node structure-$app:t5 -e "const {LoggerModule}=require('@connectgnu/logger'); console.log('$app', typeof LoggerModule.forRoot)"; done
```
Expected: `BUILD_OK`, 두 앱 모두 `function`. `Cannot find module '@connectgnu/logger'`이면 `pnpm deploy`가 workspace 의존성을 복사하지 않은 것이다(Review Focus 2). 다음 순서로 고치고 `Ruling:`을 남긴다. (1) `pnpm deploy`의 출력 `/out/node_modules/@connectgnu`를 확인하고 `files` 필드를 점검한다. (2) 안 되면 Dockerfile의 prod 단계에서 `COPY --from=build /app/libs/logger /app/node_modules/@connectgnu/logger`로 직접 복사한다. 전체 기동(DB 연결)은 Task 7에서 확인한다.

- [ ] **Step 9: Commit**

```bash
cd /Users/dongho/Desktop/Github/Server-Node && git status --porcelain | head -20
git add -A . ':!apps/*/dist' && git commit -m "$(cat <<'EOF'
♻️ refactor: 로거 모듈을 libs/logger로 추출해 api와 batch가 공유

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
EOF
)"
```
(`git add` 전에 의도하지 않은 파일이 없는지 `git status`로 확인한다.)

---

### Task 6: batch `domain/`, `type/` 폴더 평탄화

**Files:**
- Move(`git mv`): 엔티티 7개와 타입 4개(아래 목록)
- Modify: batch 안의 상대 import가 있는 모든 `*.ts`(스크립트가 수정)

**Interfaces:**
- Consumes: Task 2~5 이후의 batch 상태
- Produces: `jobs/<작업>/` 바로 아래와 `scrape-run/` 바로 아래에 파일이 위치. 파일 이름은 바뀌지 않는다.

이동 목록(모두 `apps/batch/src/batch/` 기준):
```
jobs/academic-calendar/domain/academic-calendar.entity.ts   → jobs/academic-calendar/
jobs/academic-calendar/type/parsed-academic-schedule.ts     → jobs/academic-calendar/
jobs/cafeteria/domain/cafeteria.entity.ts                   → jobs/cafeteria/
jobs/cafeteria/domain/cafeteria-diet.entity.ts              → jobs/cafeteria/
jobs/cafeteria/type/parsed-cafeteria-menu.ts                → jobs/cafeteria/
jobs/notice/domain/notice.entity.ts                         → jobs/notice/
jobs/notice/domain/notice-category.entity.ts                → jobs/notice/
jobs/notice/type/parsed-notice.ts                           → jobs/notice/
jobs/shuttle/domain/shuttle-timetable.entity.ts             → jobs/shuttle/
jobs/shuttle/type/parsed-shuttle-timetable.ts               → jobs/shuttle/
scrape-run/domain/scrape-run.entity.ts                      → scrape-run/
```
`jobs/shuttle/error/`와 `http/error/`는 이번 범위가 아니므로 그대로 둔다.

- [ ] **Step 1: 이동과 import 재작성 스크립트 작성**

`/private/tmp/claude-501/s/654656308385/scratchpad/structure/flatten-batch.js` (사용법: `node flatten-batch.js`; `--dry`로 이동 목록만 출력):
```js
'use strict';
const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const SRC = '/Users/dongho/Desktop/Github/Server-Node/apps/batch/src';
const dry = process.argv.includes('--dry');
const all = cp.execSync('git ls-files "*.ts"', { cwd: SRC }).toString().trim().split('\n');
const exists = new Set(all);

// batch/jobs/<작업>/(domain|type)/x.ts 와 batch/scrape-run/domain/x.ts 를 위로 올린다.
const re = /^(batch\/(?:jobs\/[^/]+|scrape-run))\/(?:domain|type)\/([^/]+\.ts)$/;
const moves = {};
for (const f of all) {
  const m = f.match(re);
  if (!m) continue;
  const to = `${m[1]}/${m[2]}`;
  if (exists.has(to)) throw new Error(`collision: ${to}`);
  moves[f] = to;
}
console.log(`moves: ${Object.keys(moves).length}`);
for (const [a, b] of Object.entries(moves)) console.log(`  ${a} -> ${b}`);
if (dry) process.exit(0);
const mapped = f => moves[f] ?? f;

function resolveTarget(fromFile, spec) {
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), spec));
  for (const c of [`${base}.ts`, `${base}/index.ts`, base]) if (exists.has(c)) return c;
  return null;
}

for (const f of all) {
  const original = fs.readFileSync(path.join(SRC, f), 'utf8');
  const rewritten = original.replace(/(['"])(\.{1,2}\/[^'"\n]*)\1/g, (match, q, spec) => {
    const target = resolveTarget(f, spec);
    if (!target) return match;
    const nf = mapped(f);
    const nt = mapped(target);
    if (nf === f && nt === target) return match; // 둘 다 안 움직이면 그대로
    let rel = path.posix.relative(path.posix.dirname(nf), nt.replace(/\.ts$/, '').replace(/\/index$/, ''));
    if (!rel.startsWith('.')) rel = `./${rel}`;
    return `${q}${rel}${q}`;
  });
  if (rewritten !== original) fs.writeFileSync(path.join(SRC, f), rewritten);
}
for (const [a, b] of Object.entries(moves)) cp.execSync(`git mv "${a}" "${b}"`, { cwd: SRC });
console.log('done');
```

- [ ] **Step 2: 드라이런**

Run: `node /private/tmp/claude-501/s/654656308385/scratchpad/structure/flatten-batch.js --dry`
Expected: `moves: 11`과 위 목록 11줄이 정확히 나온다. `collision`이 나오면 중단하고 원인을 확인한다.

- [ ] **Step 3: 이동 전에 `__dirname`과 파일 경로 사용 확인**

Run: `cd /Users/dongho/Desktop/Github/Server-Node/apps/batch/src && for f in $(git ls-files 'batch/jobs/*/domain/*.ts' 'batch/jobs/*/type/*.ts' 'batch/scrape-run/domain/*.ts'); do grep -Hn "__dirname\|readFileSync\|require(" $f; done; echo checked`
Expected: `checked`만 출력(이동 대상 파일은 경로에 의존하는 코드가 없다). 출력이 있으면 그 파일의 경로 의존을 이동 후에도 맞게 고친다.

- [ ] **Step 4: 이동 실행과 확인**

Run:
```bash
node /private/tmp/claude-501/s/654656308385/scratchpad/structure/flatten-batch.js | tail -2
cd /Users/dongho/Desktop/Github/Server-Node && git status --porcelain | awk '{print $1}' | sort | uniq -c
find apps/batch/src -type d \( -name domain -o -name type \) | head
pnpm --filter @connectgnu/batch build 2>&1 | tail -5
pnpm --filter @connectgnu/batch test 2>&1 | grep -E "^Tests:|✕|FAIL"
for t in lint:check knip; do pnpm --filter @connectgnu/batch $t > /dev/null 2>&1; echo "batch $t exit=$?"; done
```
Expected: `done`, `git status`에 `R`(rename) 11개와 `M`(수정) 여러 개, 빈 `domain/`, `type/` 폴더가 남지 않는다(`find` 출력 없음), 빌드 오류 없음, `Tests: 87 passed, 87 total`, `lint:check`와 `knip`이 `exit=0`. 린트가 import 정렬이나 포맷 때문에 실패하면 `pnpm --filter @connectgnu/batch lint`(`--fix`)로 같은 종류의 변경만 추가한다. 빌드가 `Cannot find module`로 실패하면 스크립트가 놓친 import(예: 문자열 템플릿, 동적 import)이므로 해당 줄만 직접 고치고 `Ruling:`을 남긴다.

- [ ] **Step 5: 이동이 순수 이동임을 확인**

Run: `cd /Users/dongho/Desktop/Github/Server-Node && git add -A apps/batch && git diff --cached -M --stat | tail -3; git diff --cached -M -w | grep -E "^[+-][^+-]" | grep -vE "^[+-]\s*(import|\} from|jest\.mock|.*from '\.)" | head`
Expected: 마지막 `grep` 출력이 (import 경로 변경 줄을 제외하면) 비어 있거나 import 관련 줄뿐이다. 클래스와 함수 본문이 바뀐 줄이 있으면 원인을 확인하고 되돌린다.

- [ ] **Step 6: Commit**

```bash
cd /Users/dongho/Desktop/Github/Server-Node && git commit -m "$(cat <<'EOF'
♻️ refactor: batch 작업 폴더의 domain, type 폴더를 평탄화

파일 이름은 그대로 두고 위치만 작업 폴더 바로 아래로 옮긴다.
이동한 파일의 import 경로만 수정했고 본문은 변경하지 않았다.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
EOF
)" && git log --oneline -1
```

---

### Task 7: 전체 검증과 마무리

**Files:**
- 코드 변경 없음 (문제가 발견되면 해당 Task의 파일을 수정)

**Interfaces:**
- Consumes: Task 1의 기준선과 이미지 목록, 로거 샘플, 임시 리소스 없음(이 Task에서 임시 Postgres를 만든다)
- Produces: 최종 보고(PR 설명용 수치와 `.github` 반영 목록)

- [ ] **Step 1: 빈 체크아웃에서 CI 순서대로 실행 (Review Focus 3)**

Run:
```bash
cd /Users/dongho/Desktop/Github/Server-Node && S=/private/tmp/claude-501/s/654656308385/scratchpad/structure
rm -rf $S/clean && git worktree add -q $S/clean HEAD && cd $S/clean
for app in api batch; do
  pnpm install --frozen-lockfile --filter @connectgnu/$app... --config.confirmModulesPurge=false > $S/clean-install-$app.log 2>&1; echo "$app install exit=$?"
  for t in lint:check knip test build; do pnpm --filter @connectgnu/$app $t > $S/clean-$app-${t//:/_}.log 2>&1; echo "$app $t exit=$?"; done
done
grep -hE "^Tests:" $S/clean-api-test.log $S/clean-batch-test.log
```
Expected: 10개 모두 `exit=0`, `Tests: 167 passed`(api), `Tests: 87 passed`(batch). 어느 단계든 빌드 산출물이 없어서 실패하면(예: `@connectgnu/logger`의 타입 해석) `libs/` 안에 숨은 빌드 의존이 있다는 뜻이므로 해당 Task로 돌아가 고친다. 끝나면 `cd /Users/dongho/Desktop/Github/Server-Node && git worktree remove --force $S/clean`으로 정리한다. admin 테스트도 루트에서 `pnpm --filter @connectgnu/admin test`로 확인한다(`Tests  126 passed`).

- [ ] **Step 2: 이미지 빌드와 기동**

Run:
```bash
cd /Users/dongho/Desktop/Github/Server-Node && S=/private/tmp/claude-501/s/654656308385/scratchpad/structure
docker build -q -f apps/api/Dockerfile --target prod -t structure-api:final . >/dev/null && docker build -q -f apps/batch/Dockerfile --target prod -t structure-batch:final . >/dev/null && echo BUILD_OK
docker rm -f structure-db structure-api-final structure-batch-final >/dev/null 2>&1; docker network create structure-net >/dev/null 2>&1
docker run -d --name structure-db --network structure-net -e POSTGRES_PASSWORD=pw -e POSTGRES_DB=app postgres:16-alpine >/dev/null
for i in $(seq 1 40); do docker exec structure-db pg_isready -U postgres >/dev/null 2>&1 && break; sleep 1; done; sleep 3
cd supabase/migrations && for f in *.sql; do docker exec -i structure-db psql -U postgres -d app -v ON_ERROR_STOP=0 < "$f" >/dev/null 2>&1; done; cd ../..
docker run -d --name structure-api-final --network structure-net -p 13114:3000 -e DB_HOST=structure-db -e DB_PORT=5432 -e DB_USERNAME=postgres -e DB_PASSWORD=pw -e DB_DATABASE=app structure-api:final >/dev/null
for i in $(seq 1 30); do curl -sf localhost:13114/api/health && break; sleep 1; done; echo
docker run -d --name structure-batch-final --network structure-net -e DB_HOST=structure-db -e DB_PORT=5432 -e DB_USERNAME=postgres -e DB_PASSWORD=pw -e DB_DATABASE=app structure-batch:final >/dev/null
sleep 15
for c in structure-api-final structure-batch-final; do echo "== $c: $(docker inspect $c --format '{{.State.Status}} exit={{.State.ExitCode}} restarts={{.RestartCount}}')"; docker logs $c 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | grep -E "EntityMetadataNotFound|Cannot find module|TypeORMError|Nest can't resolve" | head -3; done
docker logs structure-api-final 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | head -3 | cut -c1-120; docker logs structure-batch-final 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | head -3 | cut -c1-120
```
Expected: `BUILD_OK`, `{"status":"ok","database":"up"}`, 두 컨테이너 모두 `running exit=0 restarts=0`, 오류 grep 출력 없음, 로그 첫 줄들의 접두가 api는 `[connect-gnu]`, batch는 `[connect-gnu-batch]`. batch가 외부 사이트 접속 실패로 `잡 실행 중 에러`를 남기는 것은 정상이다(이전 기준선에서도 같다).

- [ ] **Step 3: 이미지 파일 목록 비교**

Run:
```bash
B=/private/tmp/claude-501/s/654656308385/scratchpad/structure/baseline
for app in api batch; do
  docker run --rm --entrypoint sh structure-$app:final -c 'ls dist | head -50; ls node_modules | wc -l; ls node_modules/@connectgnu' > $B/image-$app.after.txt 2>&1
  docker image inspect structure-$app:final --format '{{.Size}}' >> $B/image-$app.after.txt
  echo "== $app"; diff $B/image-$app.before.txt $B/image-$app.after.txt
done
```
Expected: `dist` 목록의 차이는 없고(batch의 `domain/`, `type/`은 컴파일 후 폴더 구조가 달라질 수 있으니 `dist` 하위 구조 차이는 예상된 것인지 확인), `node_modules`에 `@connectgnu/logger`가 추가로 보이며 크기 차이는 작다.

- [ ] **Step 4: 임시 리소스 정리**

Run:
```bash
docker rm -f structure-api-final structure-batch-final structure-db >/dev/null 2>&1; docker network rm structure-net >/dev/null 2>&1
docker rmi structure-api:before structure-batch:before structure-api:t3 structure-batch:t3 structure-api:t5 structure-batch:t5 structure-api:final structure-batch:final >/dev/null 2>&1
echo "남은 structure- 컨테이너: $(docker ps -a --format '{{.Names}}' | grep -c '^structure-')  이미지: $(docker images --format '{{.Repository}}' | grep -c '^structure-')"
cd /Users/dongho/Desktop/Github/Server-Node && git worktree prune && git status --porcelain | head -3 && git log --oneline dev..HEAD 2>/dev/null | head -20
```
Expected: 남은 리소스 0, 작업 트리 깨끗. 사용자의 다른 컨테이너는 건드리지 않는다.

- [ ] **Step 5: 최종 보고에 포함할 것**

- 단계별 커밋 목록과, **포맷 전용 커밋의 해시**(Task 2, 필요하면 Task 4의 포맷 커밋)를 `git blame --ignore-rev`용으로 제시
- 테스트 수(api 167, batch 87, admin 126, logger 3), 로거 출력 비교 결과(동일), 이미지 크기 변화
- eslint 9 전환에서 규칙을 낮춘 항목 전체(원장의 `Ruling:` 목록)
- **사용자가 `.github`에 직접 반영해야 할 것:**
  - `api-ci`, `api-cd`, `batch-ci`, `batch-cd`의 `paths` 필터에 `libs/**` 추가
  - 워크플로의 `.npmrc` 경로는 이미 없는 파일을 가리키는 상태(②에서 삭제, 무해)
- push와 PR 생성은 사용자 확인 후 진행한다.

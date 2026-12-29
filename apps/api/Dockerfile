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
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/batch/package.json apps/batch/package.json
COPY apps/admin/package.json apps/admin/package.json
COPY libs/config/package.json libs/config/package.json
COPY libs/logger/package.json libs/logger/package.json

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
COPY libs libs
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
COPY libs libs
CMD ["pnpm", "--filter", "@connectgnu/api", "start:dev"]

# --------------------
# prod runtime
# --------------------
FROM base AS prod
ENV NODE_ENV=production
COPY --from=build /out/node_modules /app/node_modules
COPY --from=build /app/apps/api/dist /app/dist

CMD ["node", "dist/main"]

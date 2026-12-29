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
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/batch/package.json apps/batch/package.json
COPY apps/admin/package.json apps/admin/package.json
COPY libs/config/package.json libs/config/package.json
COPY libs/logger/package.json libs/logger/package.json

# --------------------
# build
# --------------------
FROM manifests AS build
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter @connectgnu/batch...
COPY apps/batch apps/batch
COPY libs libs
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

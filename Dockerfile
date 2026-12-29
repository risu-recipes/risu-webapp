# Build the web app, then run it with the API on Bun.
#   docker build -t risu .

# Base images are pinned by digest (the tag beside it is for reading); update both together.
# The web build is platform independent: it runs natively on the builder, also for arm64 images
FROM --platform=$BUILDPLATFORM node:24-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS web
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable
WORKDIR /repo
# The packages come first, from the lockfile alone, so their layer is reused until a dependency changes
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .pnpmfile.cjs ./
RUN pnpm fetch
COPY . .
RUN pnpm install --offline --frozen-lockfile
RUN pnpm --filter @risu/web build

# The API with only its production dependencies, @risu/shared included. Runs on the target platform, so
# sharp installs the prebuilt binary (libvips) for amd64 or arm64
FROM node:24-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS api
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .pnpmfile.cjs ./
RUN pnpm fetch
COPY . .
# Not --offline: deploy looks up the versions of @risu/shared's dependencies in the registry
RUN pnpm --filter @risu/api --prod --prefer-offline deploy /out/api
# pnpm installs sharp for musl too (its lockfile does not say which libc a package is for); Debian never loads it.
# deploy also links @risu/api to /repo, which the image lacks and `docker cp` refuses; links left dangling go too
RUN rm -rf /out/api/node_modules/.pnpm/@img+sharp-*linuxmusl-* /out/api/node_modules/.pnpm/node_modules/@risu/api \
    && find /out/api -xtype l -delete

# Change .bun-version with this one: it is what the tests run on
FROM oven/bun:1.5.0-slim@sha256:87bb0c95059d336a4f0eeb75385e4035a6027e7323ac0d91587c2fa83e44123d
# The release version, shown by the API (set by the release workflow)
ARG VERSION
ENV NODE_ENV=production \
    RISU_VERSION=${VERSION} \
    RISU_SERVER_WEB_DIR=/app/web \
    RISU_STORAGE_DATA_DIR=/data
WORKDIR /app
COPY --from=api /out/api ./api
COPY --from=web /repo/apps/web/dist ./web
# `docker exec <container> reset-admin` for people who are locked out (see docs/self-hosting.md)
RUN printf '#!/bin/sh\ncd /app/api && exec bun src/cli/resetAdmin.ts "$@"\n' > /usr/local/bin/reset-admin \
    && chmod 755 /usr/local/bin/reset-admin
# The image's `bun` user has uid/gid 1000
RUN mkdir /data && chown 1000:1000 /data
USER 1000:1000
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD ["bun", "/app/api/src/cli/healthcheck.ts"]
WORKDIR /app/api
CMD ["bun", "src/index.ts"]

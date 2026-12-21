FROM node:24-bookworm-slim AS build
WORKDIR /srv/lamma
ENV NEXT_TELEMETRY_DISABLED=1 TURBO_TELEMETRY_DISABLED=1
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY . .
RUN npm install --global "$(node -p "require('./package.json').packageManager")" && pnpm install --frozen-lockfile --reporter=append-only
RUN pnpm db:generate && pnpm build

FROM build AS release
ARG REVISION
LABEL org.opencontainers.image.revision=$REVISION
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/* && \
    mkdir -p apps/admin/.next/cache apps/web/.next/cache && chown -R node:node apps/admin/.next/cache apps/web/.next/cache
USER node
ENV NODE_ENV=production CONTAINER_NETWORK=private
CMD ["pnpm","--filter","@lamma/web","start"]

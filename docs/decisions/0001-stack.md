# 0001 — Foundation stack

- Use Node 24, pnpm and Turbo with strict TypeScript and lockfile-pinned packages.
- Use Next.js for both web boundaries and NestJS for the modular API. Other processes expose lightweight liveness endpoints until their domains arrive.
- Use Prisma with PostgreSQL and separate Redis instances for cache and BullMQ. Port 6380 is reserved for the queue.
- Deliver the example job with a database receipt so queue redelivery is safe.
- Use a network-only service worker until public, immutable assets have a reviewed caching policy.
- Generate local secrets once per checkout. Publish development ports only on loopback.
- Use digest-pinned [community builds](https://github.com/golithus/minio-builds/releases) of MinIO and mc locally because the upstream Docker Hub images and binary downloads were withdrawn. Reassess storage before production.

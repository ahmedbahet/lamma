## 27. Local development on your laptop

The laptop will be the development environment for Lamma. It can run the website, backend, database, Redis, real-time server, game runtime and local workers.

A production-size user population should not depend on that laptop.

### 27.1 Required development tools

| Software | Purpose |
| --- | --- |
| Git | Source versioning |
| Node.js LTS | JavaScript/TypeScript runtime |
| pnpm | Workspace package manager |
| Docker Desktop or Docker Engine | Local infrastructure |
| VS Code or compatible editor | Development |
| Codex | AI-assisted coding |
| PostgreSQL client | Database inspection |
| API testing client | Endpoint development |
| Modern browser | UI and integration testing |
| FFmpeg | Media processing tests |

For Windows, WSL2 with a Linux development environment is a reasonable option.

### 27.2 Local service configuration

| Service | Proposed port |
| --- | --- |
| Website | 3000 |
| Admin dashboard | 3001 |
| Backend API | 4000 |
| Real-time gateway | 4001 |
| Game runtime | 4002 |
| PostgreSQL | 5432 |
| Redis | 6379 |
| Object storage API | 9000 |
| Object storage dashboard | 9001 |
| LiveKit signaling | 7880 |
| Local email preview | 8025 |

Database, Redis and storage administration ports must not be publicly exposed.

### 27.3 Environment configuration

```dotenv
NODE_ENV=development

WEB_URL=http://localhost:3000
ADMIN_URL=http://localhost:3001
API_URL=http://localhost:4000
REALTIME_URL=http://localhost:4001

DATABASE_URL=replace_with_local_database_url
REDIS_URL=replace_with_local_redis_url

SESSION_SECRET=replace_with_generated_secret
FIELD_ENCRYPTION_KEY=replace_with_secret_reference

STORAGE_ENDPOINT=http://localhost:9000
STORAGE_BUCKET=lamma-media
STORAGE_ACCESS_KEY=replace_me
STORAGE_SECRET_KEY=replace_me

VERIFICATION_PROVIDER=mock

WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_ACCESS_TOKEN=
WHATSAPP_APP_SECRET=
WHATSAPP_WEBHOOK_VERIFY_TOKEN=

LIVEKIT_URL=ws://localhost:7880
LIVEKIT_API_KEY=
LIVEKIT_API_SECRET=

PAYMENT_PROVIDER=mock
PAYMENT_API_KEY=
PAYMENT_WEBHOOK_SECRET=

EMAIL_PROVIDER=local
```

This is a proposed `.env.example`, not usable production credentials.

A mock verification provider is appropriate only in local development and isolated testing. It must be impossible to enable it in production.

### 27.4 Development commands

After the repository, scripts and container definitions are created, developers should be able to run:

```bash
pnpm install

docker compose up -d

pnpm db:generate
pnpm db:migrate
pnpm db:seed

pnpm dev
```

For testing:

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:integration
pnpm test:e2e
```

For production build verification:

```bash
pnpm build
```

These are the intended project commands. They will not work until the actual repository has been implemented.

### 27.5 Laptop WhatsApp gateway

The gateway is an interchangeable integration service.

In development, an authorized verification event can reach the local backend through a secured webhook endpoint or controlled test infrastructure.

The gateway validates provider events and sends a verified internal authentication event to the Lamma API.

No operator needs to manually approve each account registration.

In production, move this service to approved hosted infrastructure. If Meta does not permit the integration because of Lamma's dating functionality, the authorized alternative phone-verification provider must be used instead.


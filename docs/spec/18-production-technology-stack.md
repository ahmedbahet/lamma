## 18. Production technology stack

I recommend a TypeScript-centered monorepo with a modular backend, independent background workers and specialized real-time media infrastructure.

| Layer | Technology | Responsibility |
| --- | --- | --- |
| Frontend | Next.js | Web application and routing |
| UI | React | Interactive interfaces |
| Language | TypeScript | Shared typed development |
| Styling | Tailwind CSS | Responsive styling |
| Components | Customized shadcn/ui | Shared UI components |
| Animations | Motion | Interface transitions |
| Client state | Zustand | Local interaction state |
| Server state | TanStack Query | API queries and caching |
| Forms | React Hook Form | Form management |
| Validation | Zod | Shared request and form validation |
| Backend | NestJS | Business logic and REST API |
| Real-time | Socket.IO | Games, messaging and presence |
| Database | PostgreSQL | Durable relational data |
| ORM | Prisma | Database access and migrations |
| Cache | Redis | Temporary state and caching |
| Job queues | BullMQ | Background processing |
| Voice/video | LiveKit | WebRTC media transport |
| Image processing | Sharp | Image normalization |
| Video processing | FFmpeg | Video and audio conversion |
| Object storage | S3-compatible storage | User media |
| CDN | Approved CDN provider | Authorized media delivery |
| Authentication | Custom verification adapters | WhatsApp/SMS identity verification |
| Password hashing | Argon2id | Password security |
| API specification | OpenAPI | Backend/frontend contracts |
| Unit testing | Vitest | Logic verification |
| Browser testing | Playwright | End-to-end testing |
| Load testing | k6 | Infrastructure validation |
| Containers | Docker | Repeatable deployment |
| Reverse proxy | Caddy or Nginx | HTTPS and traffic routing |
| Infrastructure as code | Terraform/OpenTofu | Infrastructure provisioning |
| Monitoring | OpenTelemetry, Prometheus, Grafana | Service health |
| Error tracking | Sentry or approved equivalent | Error investigation |
| Version control | Git | Source management |
| CI/CD | GitHub Actions or equivalent | Testing and deployment |

Framework versions must be selected from maintained, compatible releases at implementation time and pinned in lockfiles.

Next.js supports containerized self-hosting and recommends using a reverse proxy for handling external traffic and associated security controls.

### 18.1 Why this stack?

A unified TypeScript environment enables shared interfaces between frontend, backend, game engine and validation packages.

PostgreSQL handles relationships and transactional consistency. Redis handles short-lived state, caching and coordination. LiveKit handles specialized media transmission that should not be implemented from scratch.

The architecture can scale without requiring every product module to become an independent microservice.


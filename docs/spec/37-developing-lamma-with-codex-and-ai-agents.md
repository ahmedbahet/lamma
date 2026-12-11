## 37. Developing Lamma with Codex and AI agents

A project of this size should not be built through one giant coding prompt.

The correct approach is one shared repository, one architecture, one set of contracts and multiple narrowly scoped engineering assignments.

### 37.1 AI development roles

| Role | Responsibility |
| --- | --- |
| Lead architect | Architecture and dependency decisions |
| Product engineer | Requirements and acceptance criteria |
| UI/UX engineer | Design system and user journeys |
| Frontend engineer | Screens and responsive interactions |
| Backend engineer | APIs and domain logic |
| Database engineer | Schema, migrations and indexes |
| Game engineer | Shared game engine |
| Game-module developer | Individual game implementations |
| Realtime engineer | Sockets, presence and recovery |
| Media engineer | Photo, video and voice processing |
| Security reviewer | Authentication and authorization |
| QA engineer | Automated and adversarial tests |
| DevOps engineer | Deployment and monitoring |
| Integration reviewer | Cross-module consistency |

### 37.2 Repository documents

Before assigning implementation tasks, the repository should contain:

| File | Purpose |
| --- | --- |
| `AGENTS.md` | Global coding-agent instructions |
| `PRODUCT_SPEC.md` | Full product requirements |
| `ARCHITECTURE.md` | System boundaries and technical decisions |
| `DATABASE.md` | Entity relationships and invariants |
| `API_SPEC.yaml` | OpenAPI contracts |
| `EVENTS.md` | Realtime and domain-event contracts |
| `DESIGN_SYSTEM.md` | Visual and interaction standards |
| `GAME_ENGINE.md` | Game-module interface |
| `SECURITY.md` | Security requirements |
| `PRIVACY.md` | Data and retention rules |
| `TESTING.md` | Test standards |
| `DEPLOYMENT.md` | Running and releasing |
| `IMPLEMENTATION_STATUS.md` | Verified implementation progress |

Each coding agent reads the relevant contracts before making changes.

Agents working in parallel use isolated branches or Git worktrees. Changes to shared contracts, schemas and migration ordering require coordinated review.

### 37.3 Master Codex instruction

The following can serve as the foundation for the repository's `AGENTS.md`.

```markdown
# LAMMA — Engineering Agent Instructions

You are working on LAMMA, a complete Egyptian-first production social entertainment platform.

## Product scope

Implement the full platform, including authentication, profiles, galleries, stories, friendships, discovery, communities, messaging, calls, games, dating, secret crushes, social rooms, battles, tournaments, rewards, store, payments, subscriptions, notifications, settings, support, moderation and administration.

Do not reinterpret the project as an MVP. Do not silently remove required features.

## Mandatory product rules

- New accounts require approved phone verification. WhatsApp is the requested primary provider, subject to provider approval.
- Existing users can authenticate with verified phone number and password.
- Users can edit their profiles.
- Users have one primary profile photo and a maximum of ten gallery photos.
- Stories remain visible to their permitted audience for 24 hours.
- Stories are retained for no more than six months from publication under the approved retention policy, subject to disclosed lawful exceptions.
- Dating requires explicit opt-in and appropriate adult age assurance.
- Secret crushes remain private unless mutual.
- Account blocking and permissions must be enforced across all applicable modules.
- Game states, scores, ratings and reward balances are server-authoritative.

## Engineering rules

Use the repository's agreed TypeScript stack and shared packages. Read the architecture, product specification, API contracts and database documentation before implementation.

Do not invent conflicting API contracts. Coordinate database migrations and shared-interface changes.

Never place production secrets in source code. Never expose private data in logs. Never use mock authentication, fake payments or disabled authorization in production.

Implement idempotency for critical operations, recoverable real-time state, server-side permissions, appropriate rate limits and transactional data integrity.

Every user-facing screen must include loading, empty, error, offline and success states as applicable. Support Arabic RTL, English, responsive layouts and accessible interaction.

## Required workflow

1. Inspect the existing repository.
2. Identify the assigned work package and dependencies.
3. Define implementation and acceptance criteria.
4. Implement the required functionality.
5. Add database migrations when necessary.
6. Implement automated tests.
7. Run lint, type checks, tests and build verification.
8. Review security and privacy implications.
9. Update documentation and implementation status.
10. Report changed files, completed tests, known defects and remaining blockers.

A feature is not complete merely because a screen exists. It must be connected to authorized backend operations, persist valid data, handle errors, pass applicable tests and integrate with dependent modules.

Do not claim a test passed unless it actually executed successfully. Do not claim production readiness while unresolved critical defects or external approval requirements remain.
```

This instruction should accompany detailed per-module specifications, not replace them.


## 20. Complete repository structure

```text
lamma/
│
├── apps/
│   ├── web/
│   │   ├── app/
│   │   │   ├── (public)/
│   │   │   ├── (auth)/
│   │   │   ├── (authenticated)/
│   │   │   │   ├── home/
│   │   │   │   ├── games/
│   │   │   │   ├── chats/
│   │   │   │   ├── dating/
│   │   │   │   ├── discover/
│   │   │   │   ├── communities/
│   │   │   │   ├── profile/
│   │   │   │   ├── stories/
│   │   │   │   ├── rooms/
│   │   │   │   ├── battles/
│   │   │   │   ├── tournaments/
│   │   │   │   ├── store/
│   │   │   │   ├── rewards/
│   │   │   │   ├── notifications/
│   │   │   │   └── settings/
│   │   │   └── join/
│   │   ├── components/
│   │   ├── features/
│   │   ├── hooks/
│   │   ├── providers/
│   │   ├── services/
│   │   ├── stores/
│   │   ├── styles/
│   │   └── public/
│   │
│   ├── admin/
│   │   ├── app/
│   │   ├── components/
│   │   └── features/
│   │
│   ├── api/
│   │   └── src/
│   │       ├── auth/
│   │       ├── accounts/
│   │       ├── profiles/
│   │       ├── friendships/
│   │       ├── communities/
│   │       ├── feed/
│   │       ├── discovery/
│   │       ├── search/
│   │       ├── messaging/
│   │       ├── calls/
│   │       ├── stories/
│   │       ├── media/
│   │       ├── dating/
│   │       ├── rooms/
│   │       ├── games/
│   │       ├── matchmaking/
│   │       ├── battles/
│   │       ├── tournaments/
│   │       ├── economy/
│   │       ├── payments/
│   │       ├── subscriptions/
│   │       ├── notifications/
│   │       ├── moderation/
│   │       ├── support/
│   │       ├── analytics/
│   │       ├── admin/
│   │       └── common/
│   │
│   ├── realtime/
│   ├── game-runtime/
│   ├── worker/
│   ├── media-worker/
│   ├── scheduler/
│   └── auth-gateway/
│
├── packages/
│   ├── database/
│   │   ├── prisma/
│   │   ├── migrations/
│   │   └── seeds/
│   ├── shared-types/
│   ├── validation/
│   ├── api-client/
│   ├── ui/
│   ├── design-tokens/
│   ├── localization/
│   ├── permissions/
│   ├── event-contracts/
│   ├── game-engine/
│   ├── game-modules/
│   │   ├── egyptian-trivia/
│   │   ├── who-knows-me/
│   │   ├── egyptian-movies/
│   │   ├── football-quiz/
│   │   ├── bluff-master/
│   │   ├── truth-or-dare/
│   │   ├── would-you-rather/
│   │   ├── most-likely-to/
│   │   ├── word-challenge/
│   │   ├── secret-impostor/
│   │   ├── xo/
│   │   ├── compatibility/
│   │   ├── guess-emoji/
│   │   ├── four-in-a-row/
│   │   ├── memory-match/
│   │   ├── draw-and-guess/
│   │   ├── quick-reflex/
│   │   ├── finish-the-phrase/
│   │   ├── riddles/
│   │   └── egyptian-challenge/
│   ├── security/
│   ├── observability/
│   └── config/
│
├── integrations/
│   ├── whatsapp/
│   ├── sms/
│   ├── email/
│   ├── livekit/
│   ├── payments/
│   ├── age-assurance/
│   └── media-moderation/
│
├── infrastructure/
│   ├── docker/
│   ├── terraform/
│   ├── reverse-proxy/
│   ├── monitoring/
│   ├── backup/
│   └── deployment/
│
├── tests/
│   ├── unit/
│   ├── integration/
│   ├── e2e/
│   ├── security/
│   ├── load/
│   └── fixtures/
│
├── docs/
│   ├── product/
│   ├── architecture/
│   ├── database/
│   ├── api/
│   ├── ux/
│   ├── security/
│   ├── operations/
│   └── decisions/
│
├── scripts/
├── .github/workflows/
├── .env.example
├── compose.yaml
├── compose.production.yaml
├── pnpm-workspace.yaml
├── turbo.json
├── package.json
├── pnpm-lock.yaml
├── AGENTS.md
└── README.md
```

This structure enables multiple Codex sessions to develop different modules while sharing agreed database, API, game-engine and UI contracts.


# P13 — Stories, home feed and recommendations
Model: GPT-6.2 Sol · Effort: medium
Prerequisites: P12
Spec: 10; 04
Skills: lamma-backend-module, lamma-ui-screen

## Steps
1. Stories: `stories` with `published_at`, `expires_at = +24h`, `delete_at = +6 months`; `story_media`, audiences (everyone eligible, friends, close friends, custom, exclusions), views, reactions, polls and votes, `close_friends`.
2. Backend rejects viewer access after `expires_at` regardless of job state; media URLs expire in step.
3. Jobs: `stories.expire`, `stories.purge` (media, thumbnails, views, reactions); owner archive until `delete_at`; early delete.
4. Editor: text canvas, photo/video (30 s, 30 MB), crop and trim, stickers, interactive stickers (poll, question, game invite, room invite, achievement); 20 items per rolling 24 h.
5. Viewer: full-screen, progress, pause, swipe, reactions, private replies into chat, report; owner insights.
6. Home: greeting, story bar, featured content (admin-managed table), continue playing, online friends, live rooms slot (filled in P14), friend activity feed from `activity_events` with cursor pagination, daily challenges slot.
7. Recommendations: transparent weighted scoring from §4.3 with hard privacy filters; chronological feed toggle.

## Acceptance
- A story is unreachable by viewers one second after `expires_at` (time-travel test).
- Purge removes every stored object for a story (storage listing test).
- Dating, crush and private-room activity never appears in the feed.

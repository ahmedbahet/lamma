# P02 — Permissions, profiles and media pipeline
Model: GPT-6.2 Sol · Effort: medium
Prerequisites: P01
Spec: 09; 24; 15 §15.1; 25 §25.3
Skills: lamma-backend-module, lamma-ui-screen

## Steps
1. `packages/permissions`: policy engine (subject, action, resource), staff and community roles, feature-specific account restrictions, block and mute checks. Tables `user_blocks`, `user_mutes`.
2. Profiles: full `user_profiles`, `user_privacy_settings`, `profile_preferences`, `user_statistics`. `GET/PATCH /profiles/me`, `GET /profiles/{username}` with field-level visibility.
3. Media: `media_assets` with the §24.1 state machine, `POST /media/uploads` (presigned, quarantine bucket, size limits), `POST /media/uploads/{id}/complete`, content sniffing by file bytes.
4. `media-worker`: validate, strip EXIF, Sharp variants (512px profile, 1600px long edge, WebP thumbnail), HEIC when supported, status updates; abandoned-upload cleanup job (24 h).
5. Media authorization service and signed delivery URLs whose expiry follows access rules.
6. Gallery: 10 numbered slots reserved in a transaction, one primary profile photo (partial unique index), upload, replace, reorder, delete, per-photo visibility.
7. Screens: `/u/[username]`, `/profile/me`, `/profile/edit`, `/profile/gallery` (crop, rotate, progress, retry, drag to reorder).

## Acceptance
- 11 parallel uploads end with exactly 10 gallery photos.
- A private or deleted photo can't be fetched by another user or with an old URL after expiry.
- EXIF location is absent from every variant.
- A blocked user gets the same response as for a nonexistent profile.

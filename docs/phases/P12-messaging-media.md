# P12 — Chat media, voice notes, search and invites
Model: GPT-6.2 Sol · Effort: medium
Prerequisites: P11
Spec: 06 §6.3; 24 §24.3 (media jobs)
Skills: lamma-backend-module, lamma-ui-screen

## Steps
1. `message_attachments` using the P02 media pipeline; photos (15 MB), video (50 MB, FFmpeg compress + poster), limits from config.
2. Voice notes: in-browser recording, upload, FFmpeg normalization, waveform, playback speed; 3-minute cap.
3. Interactive message types: game invitation (opens room), story reply (linked, used in P13), virtual gift placeholder type (filled in P16).
4. Forwarding rules for eligible content; message search within permitted history (Postgres full text with Arabic normalization).
5. Report message entry point writing to a `reports` stub table (full flow in P19).
6. [stretch] GIF picker behind a provider interface (disabled until a licensed provider is chosen).

## Acceptance
- Attachments from a conversation can't be fetched by non-members or after leaving.
- Voice note records, uploads and plays on Android Chrome and iOS Safari (Playwright WebKit + Chromium).

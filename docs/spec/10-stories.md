## 10. Stories — الحالات

Stories provide lightweight daily social engagement.

### 10.1 Story types

Core types include text, photo/video media, challenges and game results. Additional types include polls, questions, room invitations, achievements, tournament results and community announcements.

### 10.2 Story editor

The editor supports a text canvas, background colors, media uploads, cropping, video trimming, emoji, stickers, drawing, text overlays, preview and audience selection.

Proposed limits: 30 seconds per video story, 30 MB per video upload and 20 published story items per account per rolling 24-hour period.

Music can be added only through appropriately licensed media.

### 10.3 Story viewing experience

The viewer displays full-screen vertical media, progress indicators, pause, next/previous, swipe navigation, reactions, replies, report, mute and eligible interactive buttons.

The creator can see authorized viewer statistics and reactions. Viewer information is not publicly exposed.

Story replies enter the messaging system only when the relevant conversation permissions allow it.

### 10.4 Story retention — exact requirement

Six-month retention begins when the story is published. The system stores `published_at`, `expires_at` and `delete_at`.

```sql
expires_at = published_at + INTERVAL '24 hours'
delete_at  = published_at + INTERVAL '6 months'
```

All times use UTC, with six calendar months calculated consistently according to the retention policy.

At 24 hours, the backend rejects ordinary viewer access even if the expiration worker has not yet executed.

At six months, deletion jobs remove the media, thumbnails, database record, views and reactions unless a narrowly defined legal preservation requirement applies.

Previously issued media URLs must have expiration times consistent with story access. Expiring the database record alone is insufficient.

### 10.5 Story archive and audience controls

Proposed audience settings: everyone eligible, friends, close friends, custom audience and selected exclusions.

Expired stories may be available to the owner in a private archive for the remainder of the six-month period. Users can delete stories earlier.

Users must be informed that although Lamma restricts access after expiration, it cannot guarantee that another user has not captured the content.

Frontend: `/stories/create`, `/stories/view/[id]`, `/stories/archive`, `/stories/[id]/insights`.

Database: `stories`, `story_media`, `story_audiences`, `story_exclusions`, `story_views`, `story_reactions`, `story_polls`, `story_poll_votes`, `close_friends`.


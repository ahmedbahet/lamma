## 4. Home section — الرئيسية

Home is the personalized dashboard of the entire Lamma ecosystem. A typical homepage includes a localized greeting, the user's story, friend stories, a featured challenge such as **تحدي الأفلام المصرية**, shortcuts to rooms, battles and rewards, a live-room preview and friend activity with contextual actions.

All sample names and activities in product mockups are illustrative and fictional.

### 4.1 Homepage components

| Component | Functionality |
| --- | --- |
| Personal greeting | Display name, localized greeting |
| Story carousel | Active, permitted stories |
| Featured event | Admin-selected campaigns |
| Continue playing | Return to unfinished games |
| Quick play | Start suitable matchmaking |
| Online friends | Available friends, according to privacy settings |
| Live rooms | Rooms eligible for the current user |
| Friend activity | Games, achievements and shared content |
| Suggested people | Relevant friendship recommendations |
| Communities | Joined and recommended communities |
| Daily challenges | Available competitive activities |
| Missions | Optional progression objectives |
| Upcoming events | Scheduled tournaments and gatherings |

### 4.2 Activity feed

Feed items are structured events, not arbitrary text posts.

Examples include completing a game, winning a tournament, creating a public room, joining a community, earning a badge or voluntarily sharing an achievement.

Users can react, comment on supported public activities, mute an account, hide an item, report content or initiate a game challenge directly.

Sensitive events such as dating likes, crushes, private messages, account changes and private room participation must never enter the general feed.

### 4.3 Recommendation system

Start production recommendations with a transparent scoring model.

| Signal | Example weight |
| --- | --- |
| Friendship and mutual connections | 30% |
| Shared interests | 25% |
| Previous gaming activity | 20% |
| Recent eligible activity | 15% |
| Language and regional relevance | 10% |

These are configurable initial weights rather than a validated ranking algorithm.

Safety and privacy eligibility are hard filters applied before scoring. Users can switch to a chronological feed or reduce personalized recommendations.

Frontend: `/home`, `/activity`, `/events`, `/search`.

Backend: `FeedService`, `RecommendationService`, `ActivityService`, `EventService`, `FeaturedContentService`.

Database: `activity_events`, `activity_reactions`, `activity_comments`, `feed_preferences`, `featured_content`, `events`, `event_participants`.


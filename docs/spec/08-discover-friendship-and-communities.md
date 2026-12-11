## 8. Discover, friendship and communities

Discover is the non-romantic social network of Lamma.

### 8.1 Discovery tabs

| Tab | Content |
| --- | --- |
| For you | Personalized friendship suggestions |
| People | Search and browse eligible people |
| Friends | Current friends |
| Requests | Incoming and outgoing requests |
| Recent players | People encountered in games |
| Communities | Interest-based groups |
| Universities | Optional university communities |
| Events | Public eligible events |

### 8.2 People discovery

Users can filter by interests, language, approximate governorate, preferred games and community memberships where voluntarily disclosed.

The system never permits searching for users by private phone number, email, exact coordinates or hidden dating preferences.

Profile cards contain a display name, permitted photo, public interests, mutual-friend count where allowed, gaming highlights and available contact actions.

### 8.3 Friendship lifecycle

```text
NO_RELATIONSHIP
       ↓
REQUEST_PENDING
       ├── ACCEPTED → FRIENDS
       ├── DECLINED
       ├── CANCELLED
       └── EXPIRED

FRIENDS → UNFRIENDED
ANY STATE → BLOCKED
```

A friendship is a symmetric relationship represented by a canonical pair of user IDs with a uniqueness constraint.

Friend requests are rate-limited. Declined requests cannot immediately be resent repeatedly.

### 8.4 Communities

Communities are persistent groups, unlike temporary game or voice rooms. Examples include Egyptian Movie Lovers, Football Arena, Cairo Gamers and Night Lamma.

Community functionality includes public and private membership, announcements, discussion posts, group chats, scheduled voice rooms, game events, leaderboards, membership requests and moderation.

Community roles are owner, administrator, moderator and member.

Creators configure a name, description, category, language, profile image, cover image, membership rules and visibility.

Community posts support text, photos, polls and game invitations. They have their own reporting and moderation lifecycle.

Frontend: `/discover`, `/people`, `/friends`, `/friends/requests`, `/communities`, `/communities/create`, `/community/[id]`, `/events/[id]`.

Database: `friendships`, `friend_requests`, `communities`, `community_members`, `community_roles`, `community_posts`, `community_comments`, `community_reactions`, `community_invites`, `community_bans`, `interests`, `user_interests`.


## 11. Social rooms — اللمات

Lamma Rooms are live, persistent or temporary social gatherings.

### 11.1 Room discovery

Users browse active rooms, friends' rooms, community rooms, scheduled events, trending topics and invitations.

Room cards show the room name, category, host, permitted participant count, language, available speaking capacity and access type.

### 11.2 Live room interface

A live room displays its title, participant count and language; visually distinguishes the host, speakers and moderators; provides an audience list and room activity; and presents actions such as Raise Hand, Mute, Chat, Play and Leave.

### 11.3 Room modes

| Type | Access |
| --- | --- |
| Public room | Eligible registered adults |
| Friends room | Host's permitted friends |
| Private room | Invitation-only |
| Community room | Eligible members |
| University room | Authorized community participants |
| Game gathering | Game-related social session |
| Discussion | Topic-based room |
| Scheduled event | Registered attendees |
| Speed dating | Opted-in, age-assured and moderated adults |

### 11.4 Room management

A room includes a host, co-hosts, moderators, speakers and listeners.

Host controls include accepting speaking requests, changing participant roles, muting microphones, removing users, banning accounts from the room, disabling chat, locking the room, transferring ownership, starting games and ending the gathering.

Participants can mute other speakers locally, report abusive behavior, leave and choose their own microphone permissions.

No host or administrator should be able to remotely activate another person's microphone or camera without their consent.

### 11.5 Capacity and technical design

| Resource | Proposed starting limit |
| --- | --- |
| Simultaneous speakers | 12 |
| Standard room listeners | 100 |
| Moderated event audience | Up to 500, after load validation |
| Direct group call | Up to 8 participants |
| Room title | 80 characters |
| Room description | 500 characters |

LiveKit manages real-time audio/video using WebRTC. It supports self-hosted deployment with trusted TLS certificates and TURN connectivity.

The Lamma backend issues short-lived room tokens containing narrowly scoped participation permissions. Redis manages transient presence, while PostgreSQL stores durable ownership, membership and moderation information.

Room bans trigger immediate revocation and disconnection at the media server. A previously issued token must not permit a banned participant to return.

Frontend: `/rooms`, `/rooms/create`, `/rooms/[id]`, `/rooms/scheduled`, `/rooms/history`.

Database: `social_rooms`, `social_room_members`, `social_room_roles`, `room_speaking_requests`, `room_bans`, `room_events`, `room_reports`, `room_schedules`.


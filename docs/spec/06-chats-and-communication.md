## 6. Chats and communication — المحادثات

Lamma should include a complete messaging system that connects friendships, gaming, communities and dating.

### 6.1 Messaging interface

The chat inbox supports All, Friends, Groups and Requests tabs. Each row shows the avatar, conversation name, most recent message or activity, timestamp and unread count.

### 6.2 Supported conversation types

| Conversation type | Behavior |
| --- | --- |
| Direct chat | Two registered users |
| Group chat | Multiple authorized members |
| Dating chat | Mutual match or approved interaction |
| Community chat | Authorized community participants |
| Game room chat | Temporary game-related conversation |
| Social room chat | Live room text discussion |
| Support conversation | User and authorized support team |
| System conversation | Official service messages |

Each conversation type defines its own membership, permissions, history visibility and moderation rules.

### 6.3 Message functionality

| Feature | Production behavior |
| --- | --- |
| Text | Arabic, English, emojis, mixed direction |
| Photos | Validated attachments with thumbnails |
| Video | Compressed and streamed |
| Voice notes | Recording, playback and speed adjustment |
| GIFs | Approved licensed integration |
| Stickers | Standard and purchased packs |
| Replies | Reference specific messages |
| Reactions | Add or remove emoji reactions |
| Forwarding | Restricted to eligible content |
| Editing | Proposed 15-minute window |
| Delete for me | Hide from current user's view |
| Delete for everyone | Remove content within applicable policy |
| Read receipts | Privacy-controlled |
| Typing indicator | Temporary real-time state |
| Pin messages | According to conversation permissions |
| Search | Search permitted message history |
| Mute | Configurable time or indefinite |
| Archive | Remove from main inbox without deleting |
| Block | Prevent further unauthorized contact |
| Report | Submit selected content for review |
| Game invitation | Interactive message opening a game room |
| Story reply | Linked reply to a permitted story |
| Virtual gift | Validated gift transaction |

Proposed initial limits are 4,000 characters per text message, 15 MB per photo, 50 MB per video and three minutes per voice note. These limits should be adjustable after bandwidth and moderation testing.

### 6.4 Conversation screen

A conversation header shows avatar, name and permitted presence. The timeline mixes text, emoji, voice notes and interactive game-invitation cards. The composer supports applicable media and message actions.

### 6.5 Message delivery

```text
Client creates unique message ID
            ↓
Displays pending message
            ↓
Server validates sender and permissions
            ↓
Database transaction saves message
            ↓
Server acknowledges committed message
            ↓
Realtime broadcast / offline notification
            ↓
Recipient acknowledges delivery
            ↓
Recipient opens conversation
            ↓
Read receipt, if permitted
```

Message ordering uses a server-assigned sequence number within each conversation.

When a connection is interrupted, the client requests messages after its last confirmed sequence number. This prevents missing messages and duplicate display.

Socket.IO's standard delivery behavior is not a durable message-delivery guarantee, so persistence and recovery must be implemented in the application.

### 6.6 Message requests

Strangers cannot automatically enter the main inbox.

They submit a message request with a limited initial message. The recipient can accept, decline, block or report it.

Until accepted, the sender cannot repeatedly message, call or send unrestricted attachments.

### 6.7 Group conversations

Proposed group capacity: 100 participants.

Groups support an owner, administrators and members. Administrators control membership, permissions, name, image, pinned messages, invitations and restrictions.

Users removed from a group cannot receive future messages. Access to previous history depends on the group's disclosed history policy.

### 6.8 Voice and video calls

Direct calls, group calls and dating calls are included in the full production feature set.

Call functionality includes ringing, accept/decline, missed calls, microphone and camera controls, audio-device selection, call duration, reconnection and optional screen sharing where the browser supports it.

Call invitations expire after a proposed 30-second ringing period.

Use WebRTC and LiveKit for media transport. Calls are not recorded by default.

Egyptian telecom licensing and network accessibility require review before enabling production voice and video features. The Ministry of Communications and Information Technology identifies licensing requirements for regulated telecommunications services, but this alone does not establish whether Lamma's exact implementation requires a license.

### 6.9 Message privacy

The proposed architecture uses encrypted transport and encrypted server-side storage, with restricted and audited access for authorized safety and support purposes.

This is not end-to-end encryption, and Lamma must not advertise it as such. True end-to-end encryption would require a separate, independently reviewed protocol and a compatible moderation and multi-device recovery design.

Frontend: `/chats`, `/chats/[id]`, `/chats/requests`, `/chats/new`, `/groups/create`, `/calls/[id]`, `/calls/history`.

Database: `conversations`, `conversation_members`, `conversation_roles`, `messages`, `message_attachments`, `message_reactions`, `message_receipts`, `conversation_reads`, `message_requests`, `conversation_preferences`, `calls`, `call_participants`.


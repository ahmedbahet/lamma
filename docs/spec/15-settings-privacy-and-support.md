## 15. Settings, privacy and support

Settings consolidate every account-level preference.

| Category | Settings |
| --- | --- |
| Account | Name, username, email, phone |
| Security | Password, passkeys, login activity, active devices |
| Profile | Visibility, age display, interests |
| Gallery | Audience and individual-photo visibility |
| Stories | Audience, exclusions, archive |
| Friends | Who can send requests, friends-list visibility |
| Messages | Message requests, read receipts, last seen |
| Calls | Who can call, microphone/camera preferences |
| Dating | Pause, preferences, profile, delete dating data |
| Rooms | Invitations and audio preferences |
| Notifications | Categories, channels, quiet hours |
| Appearance | Dark, light, system |
| Language | Arabic, English |
| Accessibility | Reduced motion, text preferences |
| Data saver | Media autoplay and download quality |
| Purchases | Orders, receipts, subscriptions |
| Blocked accounts | Review and unblock |
| Privacy rights | Export, correction, deletion requests |
| Support | Tickets, help center, appeals |
| Legal | Terms, privacy policy, community guidelines |

### 15.1 Blocking behavior

Blocking is a platform-wide policy, not a frontend visibility toggle.

It prevents unauthorized direct messages, calls, friend requests, dating discovery, crushes, story access and invitations.

Shared public rooms and group conversations require carefully defined behavior so blocked users cannot exploit group participation to continue harassment.

The system should not explicitly notify someone that they have been blocked.

### 15.2 Account deletion

Account deletion requires reauthentication. The user receives a clear explanation of deleted data, any applicable retention obligations, subscription handling and effects on shared conversations.

The account immediately becomes unavailable to other users when deletion is initiated, with final erasure following the approved deletion workflow.

There is no automatic restoration through logging in after final deletion.

### 15.3 Support center

Support includes searchable help articles, issue categories, ticket submission, attachments, status tracking, human responses, account appeals and payment disputes.

Support agents receive only the access necessary to resolve their assigned case.

Database: `user_settings`, `user_blocks`, `user_mutes`, `support_tickets`, `support_ticket_messages`, `data_export_requests`, `account_deletion_requests`, `policy_acceptances`.


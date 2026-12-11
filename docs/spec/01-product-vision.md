# LAMMA — Full Production Project Specification

**Project:** LAMMA | لَمّة  
**Product category:** Social networking, multiplayer gaming, dating and digital entertainment  
**Primary market:** Egypt  
**Expansion market:** Middle East and North Africa  
**Platform:** Responsive web application and installable Progressive Web App (PWA)  
**Languages:** Egyptian Arabic and English  
**Product scope:** Complete production version

> العب، اتعرف، اتحدى، واتجمع.

This specification defines the complete Lamma platform, without limiting it to an MVP or pilot. All major features are included in the production scope.

It covers product functionality, screen layouts, user journeys, business rules, database architecture, backend services, APIs, real-time communication, game mechanics, security, administration, monetization, infrastructure, deployment and operational requirements.

The intention is for this to become the master reference for developing Lamma through Codex, other AI coding agents and human developers.

## 1. Product vision

Lamma is a digital social destination where users can:

- Meet new people and make friends.
- Play real-time multiplayer games.
- Participate in private and public gatherings.
- Chat through text, photos, voice notes and calls.
- Discover romantic matches and secret crushes.
- Publish stories and share experiences.
- Participate in battles, tournaments and championships.
- Build a recognizable social identity.
- Earn rewards, customize profiles and purchase virtual items.
- Create and participate in communities.

Unlike platforms that focus exclusively on dating, gaming or messaging, Lamma combines these experiences into one interconnected ecosystem.

All entertainment sections share the same accounts, friendships, permissions and progression systems.

### 1.1 Product structure

The full platform contains 15 major modules, with communities, calls, search and events implemented as integrated subsystems.

| # | Module | Arabic name |
| --- | --- | --- |
| 01 | Authentication | تسجيل الدخول |
| 02 | Home | الرئيسية |
| 03 | Games | الألعاب |
| 04 | Chats & calls | المحادثات |
| 05 | Dating & crushes | التعارف |
| 06 | Discover & communities | اكتشف |
| 07 | User profiles | البروفايل |
| 08 | Stories | الحالات |
| 09 | Social rooms | اللمات |
| 10 | Battles & tournaments | التحديات |
| 11 | Store & rewards | المتجر والمكافآت |
| 12 | Notifications | الإشعارات |
| 13 | Settings & support | الإعدادات |
| 14 | Administration | لوحة التحكم |
| 15 | Trust & safety | الأمان والإشراف |

### 1.2 Production account types

| Account type | Permissions |
| --- | --- |
| Visitor | Public landing pages and permitted game invitations |
| Guest player | Temporary participation in eligible private casual games |
| Registered user | Standard social and gaming functionality |
| Premium user | Standard functionality plus purchased premium benefits |
| Community manager | Manage an authorized community |
| Room host | Manage an authorized live room |
| Moderator | Assigned content and safety responsibilities |
| Support agent | Restricted customer support tools |
| Administrator | Authorized platform management |
| Platform owner | Restricted high-level operational controls |

I recommend an 18+ platform-wide age requirement for the full production release because Lamma combines dating, private messaging, stranger discovery and live voice communication. This is a proposed product decision, not a previously established requirement. Supporting minors would require a substantially different safety architecture.


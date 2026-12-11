## 2. Brand identity and global UX

### 2.1 Visual direction

Lamma should have a recognizable, premium, playful identity that is distinctly Egyptian without relying on stereotypical imagery.

### لَــمّــة

### LAMMA

> مش مجرد لعبة.. دي لمة.

| Token | Color |
| --- | --- |
| Background | `#100D16` |
| Surface | `#211B2E` |
| Primary | `#8B5CF6` |
| Dating | `#EC4899` |
| Rooms | `#22D3EE` |
| Rewards | `#FBBF24` |
| Success | `#22C55E` |
| Danger | `#EF4444` |

Primary calls to action include **يلا نلعب** and **اكتشف ناس جديدة**.

This is the proposed production design system.

### 2.2 Design system specifications

| Property | Specification |
| --- | --- |
| Default theme | Dark |
| Additional themes | Light and system preference |
| Arabic typography | Cairo or Tajawal |
| English typography | Inter |
| Base spacing | 4px grid |
| Card radius | 12–20px |
| Buttons | Minimum 44px touch height |
| Icons | Consistent Lucide-based icon system |
| Body text | Approximately 14–16px |
| Section headings | Approximately 20–24px |
| Navigation | Persistent app shell |
| Animation | 150–300ms for normal transitions |
| Accessibility | WCAG 2.2 AA target |
| Arabic direction | RTL throughout the interface |
| Reduced motion | Respect operating system preference |
| Haptic feedback | Where supported by device/browser |
| Data saver | Reduce autoplay, media quality and downloads |

The interface must correctly handle Arabic, English, Franco-Arabic, emojis and mixed-direction conversations.

### 2.3 Navigation

The mobile app shell provides persistent bottom navigation for Home, Games, Discover, Dating and Chats. Home presents stories, friends, activity and featured events, with quick access to online friends, live rooms and daily challenges.

On desktop, the same navigation becomes a left or right sidebar depending on the selected language. A secondary sidebar can show online friends, active rooms or conversation information.

Profile, notifications, universal search and the wallet remain accessible through the header.

### 2.4 Universal UX requirements

Every screen must include appropriate loading, empty, error, permission-denied, offline and success states. Every destructive action requires suitable confirmation, and every failed network action offers retry or recovery where possible.

The application must preserve drafts, scroll position, unfinished messages and active game state when users navigate away or temporarily lose their internet connection.

Sensitive content must not be cached by the PWA service worker in a way that exposes it after logout.


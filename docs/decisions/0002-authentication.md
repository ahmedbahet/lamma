# Authentication boundaries

- Anonymous sessions last 30 minutes. Signed-in sessions expire after 30 days.
- A separate random HttpOnly device cookie identifies previously authenticated browsers for 30 days.
- Phone verification on a new device also requires the existing password for login. Phone-only recovery requires a recognized device to protect reassigned numbers.
- Login and privilege changes rotate the session. Account restrictions revoke other sessions.
- A verified registration and account activation commit together, so incomplete accounts never reserve phone numbers.
- The API delivers a session-scoped event stream with polling fallback until the shared real-time backbone is available.
- Email confirmation uses a separate development-only mock. Production delivery awaits provider configuration.
- Usernames use one alphabet (Arabic or ASCII Latin), digits and underscores. Changes require the current password and have a 30-day cooldown.

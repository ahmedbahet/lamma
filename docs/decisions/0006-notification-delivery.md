# Notification delivery

- A login produces a security notice with a 30-day lifetime. Other producers specify expiry and a source event ID.
- The inbox is immediately available. Quiet hours use UTC and defer socket, push and email until the end of the interval.
- Security stays enabled in-app. Optional email and push default off. Each external target receives at most ten alerts per hour.
- Push is limited to known browser push services. Only opaque IDs reach sockets and push, and email uses generic text.
- PostgreSQL tracks per-target delivery. BullMQ retries four times before dead-lettering. Retries use stable message IDs and push topics.
- A provider may accept a send just before a process crash. External delivery cannot guarantee exactly-once receipt.
- Mailpit is loopback-only. No production email integration or VAPID credentials are included.

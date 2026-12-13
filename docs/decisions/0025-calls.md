# P14 call lifecycle

- The initiator and up to seven invitees occupy distinct database positions. Calls ring for 30 seconds on the server clock.
- The first acceptance starts the call. Other invitees can accept before the same original deadline.
- The initiator or the last pair ending the call closes its media room. A peer leaving a larger group relinquishes that participant's access.
- A block denies call reads and new media grants. The worker checks open calls for new blocks and closes affected media rooms through the outbox.
- Realtime notices ask clients to fetch authorized state and carry no caller or participant information.
- Joining media starts with local microphone and camera off. Device activation requires the participant's own input.

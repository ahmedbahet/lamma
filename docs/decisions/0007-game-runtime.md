# P04 game ownership and lobby defaults

- A three-second countdown starts each round. Resolution runs immediately, followed by 1.5 seconds of results. The module supplies a final score by the last round or the engine cancels.
- Runtime polls every 200 ms. A five-second Redis lease selects an owner. A PostgreSQL row lock and increasing fence serialize writes across handovers.
- State starts at version zero. Every action and deadline advances one version. Store a snapshot every five changes and at termination. Replay uses the saved random cursor and server timestamps.
- A room has one match and a fixed game version. Only enabled, registered versions can start. No playable title ships in P04.
- Private codes have 192 random bits and expire in one hour. Store a digest, return the code to the host once and revoke it on rotation, host transfer or start. The authenticated write budget applies to guesses.
- The oldest remaining registered member inherits hosting when the last connection goes offline. Guests cannot host. A departing sole eligible host closes the lobby.

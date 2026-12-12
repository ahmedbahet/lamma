# Casual Quick Play

Players choose Egypt or the wider Middle East and North Africa region, plus a supported casual game.
Tickets wait up to 30 seconds. Players may cancel or open a private room after expiry.
PostgreSQL owns ticket state and atomically seats a compatible group in an existing casual lobby.
Redis sorted sets index waiting tickets by region and game. The database can reconstruct a missing queue.
The oldest selected account hosts; ordinary room authorization, blocks and ready checks still apply.

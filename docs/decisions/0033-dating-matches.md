# Dating matches and notifications

- The pair lock used for blocks also orders dating decisions. The canonical pair has one match row.
- Likes and passes are private intents with stable request IDs. The Likes screen shows mutual likes.
- Unmatch closes the pair permanently and leaves the independent friendship intact. An enrollment created after the match cannot expose it.
- The outbox creates a private match notice per participant. Notices are read from Dating and excluded from the general notification and event stream.
- Discovery and match access apply current account, block and visibility rules even when a durable record remains.

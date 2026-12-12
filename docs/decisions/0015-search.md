# Search access

Search queries existing source tables directly, rather than publishing private data into a search-document table.
Database trigram indexes remain internal; visibility, account state, bans and blocks are enforced in each public query.
Only public profiles, public communities, enabled games and eligible public lobbies are returned.
Game labels use the shared bilingual localization catalog; private conversations and crushes are never searched.
Tournaments and conversations have no implemented searchable domain in P10 and therefore return no results.
Each category uses a UUID cursor; changing the query or category starts a new result set.

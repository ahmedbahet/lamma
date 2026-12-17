# 0028. Tournament progression and review

- Tournament organizers manage public registration and schedules. Players opt in and keep assigned seats private.
- Seed by stored rating or registration order. Round-robin and group matches use two points for a win and one for a draw.
- Double elimination keeps a player until their second loss and runs a fresh final when both finalists have one loss.
- Eliminations use seed order or a replay to settle draws. After the deadline a sole ready participant advances.
- Result corrections require a tournament-scoped grant with recent MFA and preserve an audit record. Downstream rounds already in play prevent a correction.

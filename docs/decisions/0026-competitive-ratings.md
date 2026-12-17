# 0026. Competitive rating defaults

- New players start at 1,200 and remain provisional through their first nine rated matches.
- Ratings are isolated by season and competitive game version so a rule change can start a fresh ladder.
- Score updates use rounded Elo with a zero floor and a default K factor of 32.
- Ties count as half a win. The engine supplies results for both opponents.
- Season dates are UTC and rank tiers use the thresholds in the product spec.

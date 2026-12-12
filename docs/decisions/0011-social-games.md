# P07 social games

- Bluff Master awards 100 points for a correct vote and 50 to the author for each vote their bluff receives.
- Each bluff round uses one server timer for writing and a fresh timer of the same length for voting.
- The host's locale selects the answer language throughout the room so every voting option has the same display format.
- Original synthetic prompts can run in development and tests. Production loads approved prompts only.
- Truth or Dare exposes prompts only to the requesting player. Completing or skipping a prompt has the same result.
- Most Likely To requires explicit nomination opt-in, allows withdrawal, and stores aggregate vote counts only.
- Compatibility requires two authenticated players in a private room. Its result compares counts, and both players must approve the summary copy control.

# Draw & Guess limits

An artist sends bounded batches of normalized line segments. The server accepts at most five batches per second.
Guesses are private, with at most 20 attempts per round and a 750 ms pause between attempts.
Correct guesses score one point for the guesser and artist. A round ends when all guesses are correct or time expires.
Reports are private, persisted match actions associated with a round and drawing history. Staff review tooling follows in P19.
Reports and guesses can retry against a newer drawing snapshot during the same round with their original action ID.
The canvas offers drawing controls only. A player can report prohibited marks drawn by hand.

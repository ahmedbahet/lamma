# Board game timeout

P08 does not specify a winner when an XO match deadline expires.
An unfinished XO match is marked unscored rather than awarding a win.
The existing engine owns the authoritative deadline and ends the round.
This avoids inferring a forfeit from a lost connection.
A later product decision can introduce explicit turn-based forfeits.

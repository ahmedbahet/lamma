# Quick Reflex timing

P08 leaves cue timing and latency allowance unspecified.
The seeded engine picks a cue and a delay between one and five seconds.
The runtime hides that deadline and cue until the server reveals it.
The server measures elapsed time from reveal, less a fixed 100 ms allowance.
The same allowance applies to every player and never permits early input.
Missing responses score zero; client timestamps are never trusted.

# Friend request defaults

P10 and the product spec require expiry, rate limiting and a resend cooldown without specifying durations.
Requests expire after seven days; expiry is applied when the pair or request is next accessed.
A declined request prevents the same sender from requesting the recipient again for 24 hours.
An account may create at most 20 requests per rolling day, in addition to the existing device and account write budget.
The client supplies a UUIDv7 request ID; retries return the existing request only for the same sender and recipient.
Pair-scoped transaction locks and database constraints serialize state transitions and prevent duplicate friendships.

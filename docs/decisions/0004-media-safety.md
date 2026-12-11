# Image safety and release
One private bucket separates quarantine and variants by server-generated prefixes.
The five-minute PUT binds length and requires a create-only conditional request.
Completion pins a SHA-256 digest and processing rechecks it before decoding.
Local tests exercise signature rejection, bounded decoding and metadata-free re-encoding.
These checks cannot certify malware or content safety. Production holds valid images for review pending approved scanning and moderation.
The database retains work state so BullMQ can be rebuilt after cache loss.
Upload authorization allows 60 new objects per account per day.

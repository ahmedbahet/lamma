# Phone identifiers
Keep the unique identity lookup on a versioned HMAC and store randomized AES-256-GCM ciphertext separately.
Use independent managed 32-byte hex keys for lookup and encryption, distinct from messaging and sessions.
Bind challenges to session and purpose. Never return lookup material in API responses.
Expand the schema, drain writers and run scripts/protect-phones.ts before accepting traffic.
Reruns skip converted rows. Do not roll back across this format boundary to a plaintext reader.
Keep key versions in managed recovery storage. Rotation requires a coordinated reindex and re-encryption.

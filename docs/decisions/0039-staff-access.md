# Staff access
- Provision staff separately with a discoverable passkey for ADMIN_URL and a unique authenticator secret.
- Operators supply STAFF_TOTP_KEYS as a secret JSON map from staff UUID to base64 seed (at least 20 bytes).
- Require verified user presence and a fresh 30-second TOTP. Sessions expire ten minutes after issuance.
- No default owner, public enrollment, user-session substitution or MFA fallback.
- Assign staff by object independently of consumer grants. Expose case metadata only.
- Keep limited roles on summaries or assigned records. Technical roles see operational data only.

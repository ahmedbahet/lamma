## 25. Security architecture

Security is a cross-platform requirement covering every module.

The target should be an independently reviewed security baseline aligned with OWASP ASVS Level 2, supplemented by stronger controls for administration, authentication, payments and sensitive personal data. OWASP ASVS defines testable application-security requirements.

### 25.1 Security controls

| Area | Control |
| --- | --- |
| HTTPS | TLS on every external endpoint |
| Cookies | Secure, HttpOnly and appropriate SameSite settings |
| CSRF | Origin checks and CSRF protection |
| XSS | Escaping, sanitization and Content Security Policy |
| SQL injection | Parameterized queries and validated input |
| Authorization | Object-level permission checks |
| Passwords | Argon2id and compromised-password screening |
| Sessions | Rotation, expiration and revocation |
| Webhooks | Signature checks and replay protection |
| Uploads | Quarantine, content inspection and size limits |
| API abuse | Rate limits, quotas and adaptive risk controls |
| Encryption | At-rest protection and controlled key management |
| Secrets | Secret manager; no credentials in Git |
| Administration | Strong MFA and least privilege |
| Dependencies | Version pinning and vulnerability scanning |
| Logs | Sensitive-data redaction |
| Network | Private database and cache networks |
| Backups | Encrypted, isolated and restoration-tested |
| Recovery | Documented incident and recovery procedures |

### 25.2 Proposed rate limits

These are starting configurations and require load testing and abuse tuning.

| Action | Initial limit |
| --- | --- |
| Password login | 5 failed attempts per account in 15 minutes, with adaptive controls |
| Verification starts | 3 per phone number per 15 minutes |
| Verification polling | Approximately once every 2 seconds |
| Friend requests | 20 per day for established users |
| New message requests | 5 per day initially |
| Story publishing | 20 items per rolling 24 hours |
| Gallery | 10 photos total |
| Room creation | 5 per hour |
| Dating likes | Configurable daily limit |
| Secret crushes | 5 active selections |
| General authenticated API | Endpoint-specific limits |

Rate limiting uses account, session, device and network signals as appropriate. It should not rely entirely on IP addresses, because many Egyptian mobile users may share carrier network addresses.

### 25.3 Sensitive-data classification

| Classification | Examples |
| --- | --- |
| Public | Approved public usernames, game descriptions |
| Restricted user data | Private gallery media, conversations |
| Sensitive | Phone, birth date, dating preferences |
| Highly restricted | Age-assurance information, moderation evidence |
| Security secrets | Signing keys, credentials, session secrets |
| Financial records | Orders, receipts and payment references |

Use field-level encryption where justified for sensitive identifiers, separate encryption keys, access logs and narrowly scoped internal permissions.

Do not collect precise GPS location, contact books, government identity documents or unnecessary personal attributes merely because they might become useful later.


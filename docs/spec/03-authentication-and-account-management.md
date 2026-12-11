## 3. Authentication and account management

Authentication is the foundation of Lamma. Every registered user must have a unique, verified identity.

### 3.1 Authentication methods

The original authentication requirements remain:

| Method | New users | Existing users |
| --- | --- | --- |
| WhatsApp verification | Yes | Yes |
| Phone + password | No | Yes |
| Email + password | No | No |
| Passkey security enhancement | After registration | Optional |
| WhatsApp password recovery | — | Yes, subject to provider availability |

#### Important production issue: WhatsApp policy

There is a potential blocker that must be addressed before committing to WhatsApp-only registration.

WhatsApp's Business Messaging Policy, updated on September 23, 2026, explicitly lists dating services among restricted services. Because Lamma includes dating, we cannot assume Meta will approve the proposed authentication integration, even if WhatsApp is only used for verification.

Authentication should therefore use an interchangeable verification-provider architecture:

- WhatsApp verification, if Meta approves Lamma's use case.
- SMS verification as an emergency alternative, subject to owner approval.
- Phone/password authentication for registered users.
- Optional passkeys and recovery methods.

Using unofficial WhatsApp automation on a laptop does not resolve the policy issue. The full production version must use an authorized integration.

### 3.2 Welcome and login screen

The welcome screen presents the Lamma identity, the message **أهلاً بيك في اللمة** and the subheading **العب واتعرف على ناس جديدة**. Its primary action is **Continue with WhatsApp**. Existing users can instead enter an Egyptian `+20` phone number and password, log in, or start password recovery. The screen links to the Terms and Privacy Policy.

### 3.3 WhatsApp verification process

```text
User enters their phone number
              ↓
Backend generates a secure random code
              ↓
User opens WhatsApp using a prefilled message
              ↓
User sends message to Lamma's official number
              ↓
Authorized gateway receives verification message
              ↓
Backend validates sender, code and session
              ↓
Browser receives verification status
       ┌──────┴──────┐
New account      Existing account
Registration     Authenticated
form             homepage
```

The backend creates a cryptographically random 128-bit challenge, represented as a URL-safe code. A shorter display reference can accompany it.

Example WhatsApp message:

```text
LAMMA LOGIN

Verification: LM-k7dV8qzE3sN5u2pR4xYhAw

I requested this login myself.
```

Opening WhatsApp does not automatically send the message. The user must confirm sending it.

The server verifies the sender against the phone number supplied when the challenge was created, confirms the intended action, and binds the request to the original browser session.

Meta provides the Cloud API and signed webhook mechanism required to implement the authorized version of this integration.

#### Verification rules

| Property | Proposed configuration |
| --- | --- |
| Challenge lifetime | 5 minutes |
| Challenge use | One successful consumption |
| Phone format | International E.164 |
| Active challenge | One per browser session and purpose |
| Challenge storage | Hash, not plaintext |
| Verification | Trusted provider sender identifier |
| Browser status | Real-time event with polling fallback |
| Replay protection | Atomic challenge consumption |
| Duplicate messages | Deduplicated by provider message ID |
| New login alert | Enabled |
| Failed attempts | Adaptive rate limiting |
| Phone enumeration | Generic responses |

New registrations, logins, password recovery and phone changes use separate challenge purposes. A challenge generated for one purpose cannot authorize another.

### 3.4 Registration form

After phone verification, new users complete their account.

| Field | Requirement |
| --- | --- |
| Full name | Required, private by default |
| Display name | Required, publicly visible |
| Username | Required, unique |
| Phone number | Verified, locked during registration |
| Date of birth | Required |
| Email | Required, separately verified |
| Password | Required |
| Confirm password | Required |
| Gender | Optional unless needed for an opted-in feature |
| Governorate/city | Optional |
| Interests | Optional |
| Terms acceptance | Required |
| Privacy acknowledgment | Required |
| Marketing consent | Separate and optional |

The profile wizard then offers profile photo upload, interest selection, friend invitations and a first game.

Users can skip optional onboarding without losing their account.

#### Username rules

Usernames contain 3–24 supported characters. The system normalizes usernames for uniqueness, prevents misleading Unicode impersonation, reserves official names and limits frequent username changes.

Display names support Egyptian Arabic, English and Franco-Arabic.

#### Password rules

Passwords should support long passphrases, password managers and paste functionality. Use a proposed minimum of 15 characters for password-only authentication, reject known compromised passwords, and hash passwords with Argon2id.

Do not store plaintext passwords, require arbitrary periodic password changes or expose password hashes to any administrative interface.

### 3.5 Account lifecycle

```text
UNVERIFIED
    ↓
PHONE_VERIFIED
    ↓
REGISTRATION_PENDING
    ↓
ACTIVE
    ├── RESTRICTED
    ├── SUSPENDED
    ├── DEACTIVATED
    └── DELETION_PENDING
              ↓
           DELETED
```

Account restrictions can be feature-specific. For example, a user may be temporarily prohibited from messaging while remaining able to access permitted games.

Security and safety restrictions cannot be bypassed by purchasing premium membership.

### 3.6 Sessions and recovery

Production authentication includes secure HTTP-only cookies, CSRF protection, session rotation, session revocation, active-device management, logout from all devices and reauthentication before sensitive changes.

A phone-number change requires verification of the new number and strong authorization of the existing account. Possession of a newly reassigned phone number must not automatically grant access to the previous owner's account.

If WhatsApp becomes unavailable, existing users retain phone/password access. Recovery through verified email, passkeys or an appropriately controlled support process prevents permanent account lockouts.

### 3.7 Authentication implementation

Frontend routes: `/welcome`, `/login`, `/register`, `/auth/verify`, `/forgot-password`, `/reset-password`, `/onboarding`.

Backend modules: `AuthService`, `VerificationProvider`, `WhatsAppAdapter`, `SessionService`, `RegistrationService`, `PasswordService`, `RecoveryService`, `RiskService`.

Database: `users`, `auth_identities`, `password_credentials`, `verification_challenges`, `sessions`, `passkeys`, `consent_records`, `security_events`, `webhook_receipts`.


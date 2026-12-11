## 16. Trust and safety

Trust and safety must be operational before real users receive unrestricted access to the platform.

### 16.1 Moderation system

Every eligible profile, photo, story, message, game submission, community post, room and account provides a report mechanism.

Report categories include harassment, threats, impersonation, scam, spam, sexual harassment, suspected underage participation, prohibited media, dangerous behavior, privacy violations, hate or abuse, and cheating.

### 16.2 Moderation pipeline

```text
Content submitted or reported
             ↓
Automated safety signals
             ↓
Risk prioritization
             ↓
Moderator assigned
             ↓
Evidence and policy review
             ↓
Enforcement decision
             ↓
User notification
             ↓
Appeal or case closure
```

AI moderation can assist with Arabic, Egyptian slang, Franco-Arabic and mixed-language content. However, context-dependent decisions, serious accusations and account penalties require appropriate human oversight.

### 16.3 Enforcement actions

| Severity | Possible action |
| --- | --- |
| Low | Content removal or educational warning |
| Moderate | Temporary feature restriction |
| Serious | Account suspension |
| Repeated or severe | Permanent account removal |
| Urgent safety incident | Immediate protection and specialist escalation |

Moderators must select the applicable policy reason and record a decision. Users receive an explanation where appropriate and an appeal path.

### 16.4 Live room safety

Voice rooms need immediate host moderation, participant reporting, emergency removal controls, trusted moderators and escalation to platform staff.

Continuous recording of all conversations is not recommended. Any evidence-capture functionality must be specifically disclosed, legally reviewed and proportionate to the safety purpose.

### 16.5 Abuse prevention

Authentication, messaging, discovery, uploads, room creation, invitation sending and competitive actions all have independent abuse limits.

Risk detection can use account history, unusual request patterns, duplicate submissions, compromised credentials, sudden account changes and confirmed enforcement history.

Do not expose sensitive user risk information to other ordinary users.

### 16.6 Moderator service targets

| Priority | Proposed response target |
| --- | --- |
| Credible imminent danger | Immediate escalation |
| Suspected child exploitation or serious safety incident | Urgent specialist handling |
| Active harassment in live rooms | Within minutes when reported |
| Ordinary harassment and abusive content | Within 24 hours |
| Spam and low-priority reports | Within 48 hours |
| Account appeals | Within 72 hours |

These are operational targets requiring actual staff coverage. They cannot be guaranteed by software alone.

Database: `reports`, `report_evidence`, `moderation_cases`, `moderation_decisions`, `enforcement_actions`, `appeals`, `risk_signals`, `moderator_assignments`, `moderation_audit_logs`.


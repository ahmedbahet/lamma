## 26. Privacy, legal and data governance

Lamma handles information that can create significant personal and social risks, particularly dating preferences, private photographs and conversations.

Egypt's Personal Data Protection Law No. 151 of 2020 is supplemented by Executive Regulations issued under Decree No. 816 of 2025. Legal reviews identify requirements involving licensing, data-controller responsibilities, sensitive information and international transfers.

Because the platform is intended for Egypt, legal review must precede final cloud-region selection and third-party provider commitments.

### 26.1 Required legal preparation

| Document or review | Purpose |
| --- | --- |
| Terms of service | User/platform relationship |
| Privacy policy | Collection, processing and retention |
| Community guidelines | Prohibited behavior |
| Dating safety policy | Dating-specific protections |
| Age-assurance policy | Eligibility and verification |
| Cookie policy | Essential and optional tracking |
| Payment terms | Purchases and subscriptions |
| Refund policy | Refunds and disputes |
| Data-retention policy | Retention and deletion rules |
| Staff-access policy | Internal access restrictions |
| Provider agreements | Third-party data processing |
| Incident-response policy | Security and privacy incidents |
| IP policy | Copyright and user media |
| Regulatory review | Applicable licenses, permits and obligations |

### 26.2 Proposed retention schedule

| Data | Proposed retention |
| --- | --- |
| Verification challenge | Valid for 5 minutes |
| Challenge cleanup records | Short security-related retention |
| Active sessions | Until expiration or revocation |
| Profile photos | Until removed or account deletion |
| Gallery photos | Until removed or account deletion |
| Story public visibility | 24 hours |
| Story total retention | 6 months from publication |
| Private messages | Until applicable deletion under disclosed policy |
| Abandoned uploads | Approximately 24 hours |
| Operational logs | 30–90 days |
| Raw product analytics | Proposed 90 days |
| Security audit logs | Proposed 12 months |
| Moderation evidence | Purpose-specific, legally reviewed |
| Payment records | Applicable accounting/legal period |
| Rolling backups | Proposed maximum 35 days |

Except for the fixed story requirements, these are proposed retention defaults. They must be reconciled with Egyptian law, user expectations and documented business needs.

Deletion requests must propagate to derived media, search indexes, caches and scheduled jobs. Restoring an older backup must not resurrect accounts or content that were legitimately deleted.

---

# Part III — Running the complete platform


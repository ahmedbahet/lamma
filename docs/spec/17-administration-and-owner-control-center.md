## 17. Administration and owner control center

The administration dashboard is a separate application with restricted access. Its overview includes registered and active users, online users, live rooms, games in progress, open safety cases and operational health. All dashboard data shown in mockups is illustrative.

### 17.1 Admin sections

| Section | Controls |
| --- | --- |
| Overview | Platform metrics and health |
| Users | Search, account status, permitted profile review |
| Moderation | Reports, cases, sanctions, appeals |
| Games | Game definitions, configurations and versions |
| Question manager | Create, import, translate and approve questions |
| Communities | Community reports and restrictions |
| Social rooms | Room health and emergency management |
| Dating safety | Age-assurance status and assigned safety cases |
| Tournaments | Events, brackets and disputes |
| Economy | Catalog, reward rules, reconciliation |
| Payments | Orders, refunds, disputes and settlements |
| Subscriptions | Plans and entitlements |
| Campaigns | Featured banners and approved notifications |
| Support | Tickets and appeals |
| Analytics | Acquisition, engagement and retention |
| Infrastructure | Services, queues and availability |
| Authentication | Verification-provider availability and errors |
| Configuration | Versioned platform settings |
| Feature flags | Controlled release and emergency shutdown |
| Audit logs | Traceable privileged actions |
| Staff management | Roles, permissions and access review |

### 17.2 Admin permission matrix

| Role | User accounts | Moderation | Game content | Payments | Infrastructure |
| --- | --- | --- | --- | --- | --- |
| Owner | Oversight | Oversight | Oversight | Oversight | Oversight |
| Platform admin | Authorized | Limited | Authorized | Limited | Limited |
| Moderator | Assigned cases | Yes | No | No | No |
| Game manager | No | Game-related | Yes | No | No |
| Support agent | Assigned users | Escalate | No | Limited | No |
| Finance operator | Limited | No | No | Yes | No |
| Analyst | Aggregated only | Aggregated only | Metrics | Metrics | Metrics |
| DevOps engineer | Technical only | No | No | No | Yes |

Staff accounts use strong MFA, separate credentials, short privileged sessions and detailed access auditing.

Highly sensitive operations—such as bulk exports, large wallet adjustments, privilege changes and exceptional access to private data—should require approval or a documented emergency-access process.

The owner has business control, but ordinary owner-dashboard access should not provide a hidden unrestricted facility for reading users' private messages.

---

# Part II — Complete technical architecture


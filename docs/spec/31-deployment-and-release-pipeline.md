## 31. Deployment and release pipeline

Every change to Lamma passes through an automated release process.

```text
Developer or Codex creates branch
               ↓
Code changes and tests
               ↓
Pull request
               ↓
Lint and TypeScript checks
               ↓
Unit and integration tests
               ↓
Security and dependency scans
               ↓
Build versioned container images
               ↓
Deploy to staging
               ↓
Browser and acceptance tests
               ↓
Authorized production approval
               ↓
Controlled production rollout
               ↓
Monitor errors and performance
```

Production deployments use immutable container images with traceable versions.

Database migrations use backward-compatible expansion and contraction where possible. Application rollback should not depend on reversing an unsafe destructive database migration.

### 31.1 Deployment strategies

| Strategy | Usage |
| --- | --- |
| Rolling deployment | Normal compatible changes |
| Canary deployment | Higher-risk features |
| Blue-green deployment | Major application releases |
| Feature flags | Controlled exposure |
| Emergency disable switch | Unsafe or failing modules |
| Rollback | Application regression recovery |

The target is the complete production version. Feature flags are for operational safety and release control, not a substitute for unfinished functionality.


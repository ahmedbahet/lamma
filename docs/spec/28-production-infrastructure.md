## 28. Production infrastructure

### 28.1 Domain structure

Use a brand domain after confirming domain availability and ownership.

```text
lamma.example             Landing and web application
api.lamma.example         REST API
realtime.lamma.example    Socket gateway
admin.lamma.example       Restricted staff application
media.lamma.example       Authorized media delivery
rtc.lamma.example         Voice/video signaling
status.lamma.example      Service status page
```

These are illustrative domains, not registered addresses.

### 28.2 Environment separation

| Environment | Purpose |
| --- | --- |
| Development | Local feature implementation |
| CI | Automated testing |
| Staging | Production-like integration validation |
| Production | Live platform |

Each environment has independent credentials, databases, storage buckets and provider configuration.

Production personal information must not be copied into development or staging environments. Use synthetic or appropriately anonymized datasets.

### 28.3 Production deployment layout

```text
Public internet
      ↓
CDN · WAF · Load balancer
      ↓
Web and API application instances
      ├── Realtime and game nodes
      ├── Worker and media nodes
      ├── PostgreSQL primary and standby
      ├── Redis cache and queues
      ├── Private object storage
      └── LiveKit cluster

Monitoring · Backups · Incident response span all layers.
```

A full production deployment should have redundant critical application services rather than depending on a single virtual server.

### 28.4 Initial production sizing assumptions

| Component | Illustrative starting configuration |
| --- | --- |
| Web/API | 2 instances, each 4 vCPU / 8 GB RAM |
| Real-time/game runtime | 2 instances, each 4 vCPU / 8 GB RAM |
| Workers | Separate general and media-processing capacity |
| PostgreSQL | 4–8 vCPU, 16–32 GB RAM with appropriate standby |
| Redis | Managed or redundant deployment with measured memory capacity |
| Object storage | Elastic private storage |
| LiveKit | Multiple nodes sized against active media participants |
| Load balancer | HTTPS, WebSocket support and health checks |
| Monitoring | Dedicated metrics and log storage |

These are illustrative provisioning assumptions, not verified capacity guarantees. Actual requirements depend on concurrent players, media usage, database workloads and voice participation.


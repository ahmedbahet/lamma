# Private release configuration

The base file is compose.production.yaml. Always layer compose.staging.yaml second for staging. Run node ops/check-compose.mjs to render both with synthetic inputs. This does not start services.

Keep CONFIG_ROOT separate for each environment. Mount a private tls directory with fullchain.pem and key.pem. Supply one service-name.env per app and migrate.env from the environment's credential manager. Give only the migration role DDL rights. Provision private PostgreSQL with standby, isolated cache and queue Redis, versioned private object storage, and distinct buckets and credentials externally. The repository .env.example describes service settings. Do not reuse development secrets or real data in staging.

Use WEB_HOST and ADMIN_HOST matching the HTTPS origins WEB_URL and ADMIN_URL. Set REALTIME_URL to the web origin. The web host proxies Socket.IO upgrades and API requests on the same host as the session cookie. Limit the staff origin to the staff gateway at the upstream load balancer. This configuration binds only loopback. Terminate no public traffic here. Use separate failure domains for live replicas and configure private monitoring and database failover externally.

Migrations run via the release profile once while writers are drained. The initial phone conversion is a compatibility boundary. Validate backfill, privacy register continuity and backup recovery before reopening. Refuse a rollback to code that cannot read the current schema. Production flags and mock providers stay off.

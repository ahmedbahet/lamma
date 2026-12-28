# Private release configuration

See [protected phone routing on Windows](phone.md) for an isolated synthetic preview.

The base file is compose.production.yaml. Always layer compose.staging.yaml second for staging. Run node ops/check-compose.mjs to render both with synthetic inputs. This does not start services.

Keep CONFIG_ROOT separate for each environment. Mount a private tls directory with fullchain.pem and key.pem. Supply one service-name.env per app and migrate.env from the environment's credential manager. Give only the migration role DDL rights. Provision private PostgreSQL with standby, isolated cache and queue Redis, versioned private object storage, and distinct buckets and credentials externally. The repository .env.example describes service settings. Do not reuse development secrets or real data in staging.

Use WEB_HOST and ADMIN_HOST matching the HTTPS origins WEB_URL and ADMIN_URL. Set REALTIME_URL to the web origin. The web host proxies Socket.IO upgrades and API requests on the same host as the session cookie. Limit the staff origin to the staff gateway at the upstream load balancer. This configuration binds only loopback. Terminate no public traffic here. Use separate failure domains for live replicas and configure private monitoring and database failover externally.

Migrations run via the release profile once while writers are drained. The initial phone conversion is a compatibility boundary. Validate backfill, privacy register continuity and backup recovery before reopening. Refuse a rollback to code that cannot read the current schema. Production flags and mock providers stay off.

## Promotion and rollback
Release jobs are manual on main and depend on the complete verify job. Leave runners unavailable until the production environment requires independent reviewers and prevents self-review. Restrict runner access to protected workflows. Give the dedicated builder write-only creation in immutable /private/releases. Mount that directory read-only on the two environment runners. Never publish images. Provision Node 24, pinned pnpm, Docker Compose, Chromium and private DNS on the staging runner. Configure separate host variables and a protected CONFIG_ROOT/images directory per environment.
Confirm the database backup, schema compatibility, writer drain and approval before setting SCHEMA_COMPATIBLE to confirmed. Verify the imported image ID and revision label, retain previous approved images and manifests. Verify health, error rates and latency before reopening.
Preview with node ops/release.mjs staging promote REVISION --plan. For application rollback use node ops/release.mjs production rollback PREVIOUS_SHA --plan. After independent approval a protected runner can use --apply with matching LAMMA_APPROVED_STAGE. Rollback skips migrations. Keep traffic drained on health failure. Never cross the phone conversion boundary or rewind database history for an application regression.

## Local release image check

Use a clean checkout and the same full Git revision for both commands. The example limits BuildKit to 2650 MiB and 1.5 CPUs. Use a fresh local tag for each revision.

```sh
revision=$(git rev-parse HEAD)
docker build --resource memory=2650m --resource cpu-quota=150000 --build-arg REVISION="$revision" -t "lamma-p21-local:$revision" .
node ops/test-release-image.mjs "lamma-p21-local:$revision" "$revision"
```

The checker inspects the label and default command, then runs the local image by ID with no network, no host mounts and no published ports. It checks production defaults and mock rejection, starts the auth gateway, Web and Admin sequentially and requests their health routes. Offline checks cover the fallback HTML and service worker response. Browser caching and private staging acceptance remain separate checks.

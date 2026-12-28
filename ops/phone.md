# One protected phone hostname on Windows

Use one dedicated hostname you control, e.g. `https://phone.example.invalid`. Replace it with a canonical lowercase HTTPS origin, without a path, port or trailing slash. Never use a wildcard or derive the origin from a request header. Ordinary local development still uses `pnpm dev` and the original localhost URLs without this proxy.

## Before routing anything

Use only disposable synthetic accounts, media and test data on an isolated machine. Never route a running private checkout, a Next development server or mock services to an anonymous audience. Require a deny-by-default identity gateway such as [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/) with an explicit tester allowlist and MFA for **every path**. Require HTTPS at the gateway, disable caching and request logging of private paths, and preserve WebSocket upgrades. Caddy adds a second password gate, including on invitations, assets and sockets. Neither gate replaces application login.

Start in a fresh checkout with Node 24, the pinned pnpm, Docker Desktop, FFmpeg and a trusted Caddy executable on PATH (CI uses 2.10.2). Use a new Compose project name. If another stack owns any default port, use another machine or arrange a safe shutdown first. Project names isolate data, not host ports. Check 3000, 4000–4006, 8787 and the bindings in compose.yaml. Never reuse a private .env or database.

## PowerShell from the repository root

Prepare the disposable checkout once, stopping on any error.

```powershell
pnpm install --frozen-lockfile
pnpm env:local
docker compose -p lamma-phone-test up -d --wait
pnpm db:generate
pnpm db:migrate
pnpm db:seed
```

In that checkout's ignored `.env`, **replace** these entries. Keep API_URL and storage, database and queue endpoints local. Leave CONTAINER_NETWORK unset. Do not set browser URL overrides.

```dotenv
WEB_URL=https://phone.example.invalid
REALTIME_URL=https://phone.example.invalid
VERIFICATION_PROVIDER=mock
EMAIL_PROVIDER=mock
AGE_ASSURANCE_PROVIDER=disabled
PAYMENT_PROVIDER=disabled
PAYMENTS_ENABLED=false
CALLS_ENABLED=false
VOICE_ROOMS_ENABLED=false
```

Terminal 1 builds and serves the web bundle. Use a new shell with these process-only overrides so the production-mode Next server never loads mock providers.

```powershell
$env:VERIFICATION_PROVIDER='disabled'
$env:EMAIL_PROVIDER='disabled'
$env:AGE_ASSURANCE_PROVIDER='disabled'
$env:PAYMENT_PROVIDER='disabled'
pnpm --filter @lamma/web build
if ($LASTEXITCODE -eq 0) { pnpm --filter @lamma/web start }
```

Terminal 2 runs only loopback backend processes with the synthetic development settings. No admin UI.

```powershell
pnpm exec turbo run dev --env-mode=loose --concurrency=8 --filter=@lamma/api --filter=@lamma/realtime --filter=@lamma/game-runtime --filter=@lamma/worker --filter=@lamma/media-worker --filter=@lamma/scheduler --filter=@lamma/auth-gateway
```

Terminal 3 uses a new random preview password entered interactively. Keep its hash out of Git. Use the identical WEB_URL from .env.

```powershell
$env:WEB_URL='https://phone.example.invalid'
$env:PHONE_HASH=(caddy hash-password).Trim()
node --import tsx scripts/phone-edge.ts
```

The only permitted upstream for a future protected connector on this machine is **http://127.0.0.1:8787**. Match exactly the selected hostname, with a deny fallback. Preserve the public Host and overwrite X-Forwarded-Proto with https at the trusted TLS terminator. Never forward arbitrary client forwarding headers. Allow PUT bodies with their exact Content-Length. Do not route the staff host, another port, a public IP, a wildcard or a path prefix. No inbound firewall opening is required for a local connector. These commands do not create DNS, start a tunnel or configure an account.

## Verify and switch domains

Before a phone test, check an unapproved browser is denied by the identity gateway. In a fresh approved browser, authenticate as `preview` with the temporary password, then sign in to a synthetic Lamma account. Check navigation, reconnect, a synthetic photo and logout. Confirm HTTPS requests stay on the chosen origin and the WebSocket upgrades at `wss://<host>/socket.io/`. Check that staff routes return 404. Stop on any localhost request, mixed content, missing upload length, rejected upgrade or access failure. Never bypass a gate to troubleshoot. Remove the protected route first after testing, stop the preview processes and close the shells. To switch domains, remove the old route, change both URLs, repeat all three terminals and sign in afresh. Sessions are host-only.

For isolated integration verification with disposable dependencies already provisioned, set `$env:LAMMA_CADDY_BIN=(Get-Command caddy).Source` and run `pnpm exec vitest run tests/integration/domain-routing.test.ts`. This simulates a trusted TLS terminator on loopback and uses a redirect fixture, real Caddy, API, Socket.IO and storage. It cannot certify a real device or an external gateway.

## Release boundary

For the separate [private release configuration](README.md), WEB_HOST supplies WEB_URL and REALTIME_URL. Keep a distinct staff-only ADMIN_HOST and matching ADMIN_URL behind a separate staff gateway. Only the web hostname may ever be routed for end users. Use trusted TLS and host filtering, never an unprotected route to the shared edge. Public launch still requires the provider, privacy/legal, recovery, capacity and device checks in [STATUS](../docs/STATUS.md). No production mock providers or feature enablement.

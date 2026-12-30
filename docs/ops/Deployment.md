# Deployment

## Table of Contents

- [Overview](#overview)
- [Build Promotion Strategy](#build-promotion-strategy)
- [Standalone Workers](#standalone-workers)
- [SvelteKit 3 Runtime](#sveltekit-3-runtime)
- [Environment Variables](#environment-variables)
  - [Dynamic Runtime Variables](#dynamic-runtime-variables)
  - [Configuration Strategy](#configuration-strategy)
  - [Variable Types](#variable-types)
  - [Mode Selection](#mode-selection)
- [Branch Strategy](#branch-strategy)
- [CI/CD Pipeline](#cicd-pipeline)
  - [Workflow Overview](#workflow-overview)
  - [Branch Protection](#branch-protection)
  - [Caching Strategy](#caching-strategy)
- [Deployment Environments](#deployment-environments)
- [Security Model](#security-model)

## Overview

The SvelteKit app uses Cloudflare adapter 10 and the CF CLI. Standalone service
deployments use the Cloudflare Vite plugin and CF. D1 migrations and the preview schema
check use CF. Local scripts open Miniflare directly. The app and asset service read
`cloudflare.resources.jsonc` and `cloudflare.resources.local.jsonc` in their respective
directories. Update external scripts that reference the old TOML files to use a JSONC
parser.

Remote D1 file imports and exports use Cloudflare's D1 API. Set `CLOUDFLARE_API_TOKEN`
with the appropriate D1 permissions for the configured account. A CF login alone does
not supply this token. Stop the local server before restoring SQLite files. Preview
imports require confirmation.

The legacy `sql/migrations/schema_aware_migration.sh` reset workflow supports local and
preview only. Use `bun run db:migration:run:cf:prod` for production migrations.

The development catalogue logo uploader uses the R2 S3 endpoint to preserve immutable
cache headers and prevent overwrites. Set `CLOUDFLARE_ACCOUNT_ID`, `R2_S3_ACCESS_KEY_ID`
and `R2_S3_SECRET_ACCESS_KEY` when applying uploads.

CF 1.4 has no public Node API for authenticated binding sessions. The compatibility
helper in `scripts/cloud/remote.ts` retains Wrangler for remote D1 sessions and
conditional R2 writes. Hosted asset development still uses Wrangler. The six messaging
Workers are deferred until a later release (local tag `todo/messaging-cf`).

## Build Promotion Strategy

Build each target separately with `bun run build:cf:preview` or `bun run build:cf:prod`.
These commands set both the Vite mode and `CLOUDFLARE_ENV`. A plain build has local
bindings. The generated `.cloudflare/output/v1` tree includes environment-specific
resources.

The migration scripts select a database ID from the application inventory. Local
commands use `--local --persist-to .wrangler/state` to keep the existing ledger. The
cascade check replays private copies of pending files against a schema-only database. It
checks the pending list again before applying those same copies and verifies the ledger
afterwards. A failed preflight stops the release.

The release scripts apply D1 migrations and deploy the asset service. Then
`scripts/cloud/deploy-worker.ts` copies the build into a private temporary directory,
checks the account, mode, Worker, database, entrypoint, assets and configured domains,
and adds current hub domains to the copy. It deploys both refresh consumers before
calling `cf deploy --prebuilt` there. Use the release scripts for live deployments.
Running CF directly skips the domain inventory and consumer checks.

## Standalone Workers

Run `bun run worker:check division-refresh preview` from the repository root to build
and dry-run one target. Replace the service with `location-refresh`, `mtr-refresh`,
`maintenance-scheduler`, `map-render-service` or `asset-service`. Both `preview` and
`production` are supported. The `asset-memory-repair` Worker is production-only.

Each Worker has a `cloudflare.config.ts` and its own `.cloudflare/output/v1`. The
launcher checks a private copy against the requested account, mode, Worker settings and
bindings before invoking CF with automatic provisioning disabled. Use the existing
`deploy:*` scripts for uploads. The app release still deploys division and location
refresh in order. MTR refresh remains a separate operation.

Run `bun run check:standalone` for TypeScript and
`bun test scripts/cloud/standalone.test.ts` for resource parity with the retained
Wrangler inventories. The refresh Workers use the application's D1 inventory. Asset
buckets and queue settings come from the asset service JSONC inventories.

For local assets, `bun run dev:asset-service:simulated` uses local storage and
`bun run dev:asset-service:local` uses remote R2 bindings. Both listen on loopback port 8790.
The `dev:asset-service:remote*` commands still run on Cloudflare via Wrangler.

## SvelteKit 3 Runtime

SvelteKit and adapter configuration lives in `vite.config.ts`. The optional static web
build (`SVELTE_ADAPTER=static`) removes native Worker imports through the
`HYPE_STATIC_BUILD` build constant; its fallback still requires the hosted backend for
server APIs. Application library imports use the package import map (`#lib/...`) with
explicit file extensions.

The Cloudflare adapter no longer provides `event.platform`. The first server hook reads
native `env` and `waitUntil` from `cloudflare:workers` and exposes the existing service
binding bundle through `event.locals.platform`. Adapter 10 uses the Cloudflare Vite
plugin and `cloudflare.config.ts`. The typed configuration reads the shared
`cloudflare.resources.jsonc` inventory or `cloudflare.resources.local.jsonc` with
`HYPE_LOCAL_R2=1`. The dev proxy shares `.wrangler/state/v3` with the migration tools.
Per-server links let the proxy read the selected root `.dev.vars` file and an optional
exact `HYPE_DEV_STATE` directory without copying their contents. This bundle is
app-owned; its `context.waitUntil` member preserves the service API. Remote queries
receive route-dependent filters as validated arguments rather than reading `event.url`.
Custom remote form controls must obtain their names from their owning field's `.as(...)`
method, including generated hidden inputs.

Bun applies `patches/@sveltejs%2Fkit@3.7.0.patch` to restore missing client-side
remote-query return values. SvelteKit 3.7.0 still requires this patch. Remote entry
points live in `src/lib/api/*.remote.ts`, outside directories named `server`, as
required by
[SvelteKit's remote-function rules](https://svelte.dev/docs/kit/remote-functions).
Server-only helpers remain in `src/lib/api/server/`; the framework's import guard is
left unmodified. After installing or upgrading dependencies, run
`bun run verify:sveltekit-patch` and the regression tests in
`src/tests/sveltekit-patch.test.ts` and `src/tests/remote-form-fields.test.ts`. CI
checks the installed patch and includes patch contents in dependency cache keys.
Reassess the query fix before changing the pinned patch version. The verifier also
rejects a stale installation that still contains the obsolete import-guard bypass.

The former global Kysely 0.28.17 override worked around
[Better Auth #9901](https://github.com/better-auth/better-auth/issues/9901). With Better
Auth 1.7.17, the app uses Kysely 0.29.8: the adapter no longer imports moved migration
constants from Kysely's main entry point. `@inlang/sdk` retains its separate 0.28.x
copy, as required by its declared range. The native SQLite migration, sign-up and
session paths are covered without adapter mocks by
`src/tests/kysely-adapter-compatibility.test.ts`.

The manual migration findings have been reviewed against the
[SvelteKit 3 guide](https://svelte.dev/docs/kit/migrating-to-sveltekit-3):

- Auth and root-layout URL mutations operate on `new URL(page.url.href)` copies.
- Navigation uses internal application routes. Post-auth return paths fall back to `/`
  when Kit rejects a missing route; unresolved admin-card references have no navigation
  action.
- Navigation options use `reset`, `replace`, and `shallow`. No deprecated
  `invalidateAll`, `noScroll`, or `keepFocus` usages remain. Preserving `page.state` is
  consistent with the application's panel and collection routing.
- Response helpers use native `Response` APIs; property-service SQL `json(...)`
  expressions are SQLite functions and remain unchanged.
- Remote queries receive validated prism filters and do not read request route data.
  Project form controls use attributes from their submitted form fields.
- The live adapter uses native Worker bindings rather than `platform.ctx`. The
  application-owned `locals.platform.context` compatibility API remains intentional.
- Static assets are requested from the app origin; map rendering navigates to an app
  page and external tiles/assets use their own origins. No cross-origin access to Vite's
  static assets was found, so Vite's default development CORS policy is sufficient.

`tsconfig.json` extends `$app/tsconfig` and inherits Kit 3's recommended defaults,
including `allowJs`, `checkJs`, `esModuleInterop`, `forceConsistentCasingInFileNames`,
`resolveJsonModule`, `skipLibCheck`, and `moduleResolution: "bundler"`. Only project
overrides and file selection remain in the root config. Migration validation includes
the full test suite, Cloudflare and static builds, and browser checks. The broad type
checker still reports existing application type debt; it is not a clean validation gate
yet.

## Environment Variables

### Dynamic Runtime Variables

All environment-specific configuration is read at **runtime** from the app's
`locals.platform.env`, not baked into the build.

#### Old Style (Static - Build Time)

```javascript
// ❌ Baked into build artifacts
import { PUBLIC_API_URL } from '$env/static/public'
```

#### New Style (Dynamic - Runtime)

```javascript
// ✅ Read native Worker bindings bridged by the server hook
export const GET = async ({ locals }) => {
  const apiUrl = locals.platform?.env?.PUBLIC_API_URL
}
```

### Configuration Strategy

| Variable Type      | Storage                      | Access Method           | Environment         |
| ------------------ | ---------------------------- | ----------------------- | ------------------- |
| **Public**         | `cloudflare.resources.jsonc` | `platform.env.PUBLIC_*` | All                 |
| **Worker Secrets** | Cloudflare Secrets           | `platform.env.*`        | Preview, Production |
| **Local Secrets**  | `.dev.vars`                  | `platform.env.*`        | Local only          |

### Variable Types

#### **Public Variables** (Non-sensitive)

Stored in `cloudflare.resources.jsonc` and accessible in both server and client
contexts:

```jsonc
{
  "vars": {},
  "env": {
    "preview": { "vars": {} },
    "production": { "vars": {} }
  }
}
```

**Available Public Variables:**

- `PUBLIC_DRIZZLE_LOGGER` - Enable/disable database logging
- `PUBLIC_HUB_CODE` - Hub override for development
- `PUBLIC_AZURE_TRANSLATION_REGION` - Azure translation region
- `PUBLIC_GIPHY_KEY` - Giphy API key
- `PUBLIC_SAANSEOI_API_KEY` - Optional SaanSeoi basemap key; when unset, maps use the
  legacy Hype TileJSON endpoint

#### **Secret Variables** (Sensitive)

Run `bun run auth:secrets:configure preview` or
`bun run auth:secrets:configure production` for the authentication credentials. The
Linux helper passes values to CF using an anonymous file in `/dev/shm`.

**Available Secret Variables:**

- `AUTH_SECRET` - Authentication secret
- `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` - Google OAuth credentials
- `ANONYMOUS_CLEANUP_TOKEN` - Shared Bearer credential for the maintenance scheduler
- `AUTH_FACEBOOK_ID` / `AUTH_FACEBOOK_SECRET` - Facebook OAuth credentials
- Facebook data deletion callback: `https://hype.hk/api/auth/facebook/data-deletion`
- `AZURE_TRANSLATION_KEY` - Azure translation API key
- `SUPERADMIN_USERID` - Super admin user ID

#### **Local Development**

Uses `.dev.vars` for secrets and `cloudflare.resources.jsonc` for public vars:

```bash
# .dev.vars (gitignored)
AUTH_SECRET=local-dev-secret
```

#### **Configuration Files**

```
cloudflare.resources.jsonc                # PUBLIC vars for all environments
.dev.vars                    # SECRET vars for local development only
.dev.vars.preview            # SECRET reference for preview (upload manually)
.dev.vars.production         # SECRET reference for production (upload manually)
```

**Key Principles:**

- **Public vars**: Defined in `cloudflare.resources.jsonc`, read at runtime via
  `platform.env`
- **Secret vars**: Uploaded to Cloudflare via `cf workers secrets update`, accessed via
  `platform.env`
- **No static imports**: All environment access is dynamic for build promotion
  compatibility

### Mode Selection

Environment selection is handled automatically:

- **Local**: Uses `cloudflare.resources.jsonc` vars section and `.dev.vars`
- **Preview**: Uses `cloudflare.resources.jsonc` env.preview.vars and Cloudflare secrets
- **Production**: Uses `cloudflare.resources.jsonc` env.production.vars and Cloudflare
  secrets

## Branch Strategy

```text
preview → main
   ↓       ↓
 dev +   production
 staging
```

- **Preview branch**: Shared local development, integration testing and staging. The
  primary `/home/io/code/hype` checkout stays on `preview`.
- **Main branch**: Build and deploy the approved revision for production.
- Temporary isolated worktrees may be used for verification and reconciliation;
  completed work returns to `preview`. Feature branches require an explicit request.
- Local consolidation does not push or deploy. Remote changes still follow the
  protection and validation rules below.

### Branch Protection Rules

- **Main**: Requires successful "DEPLOY :: Preview" status check (enforced for admins)
- **Preview**: Requires successful "BUILD :: Build Application" and "TEST :: Run Tests"
  status checks (enforced for admins)
- **Rebase Strategy**: All merges use rebase to maintain linear Git history
- **No Force Push**: Force pushes are disabled on protected branches

## CI/CD Pipeline

### Workflow Overview

The pipeline follows a strict promotion strategy:

1. **Development**: Work locally on `preview`; use isolated worktrees when needed
2. **PR Validation**: Build + Test on PR to preview
3. **Preview Deployment**: Build + Test + Deploy to staging
4. **Production Promotion**: Build and deploy the approved revision for production

#### **Preview Deployment** (`preview` branch):

1. **Build** → **Test** → **Deploy Preview**
2. Caches stage-specific build artifacts for validation
3. Runs full CI/CD pipeline

#### **Production Deployment** (`main` branch):

1. Run the production tests on the approved revision.
2. Build with production bindings and deploy through `bun run deploy:prod`.

#### **Pull Request Validation**:

1. **Build** → **Test** (no deployment)
2. Validates changes before merge

### Branch Protection

Enforced via `.github/settings.yml`:

#### **Main Branch**

- ✅ Requires successful preview deployment
- ✅ No direct pushes allowed
- ✅ No force pushes
- ✅ PR required from preview branch only

#### **Preview Branch**

- ✅ Requires build + test success
- ✅ No direct pushes allowed (except maintainers)
- ✅ PR required from feature branches

### Caching Strategy

#### **Dependencies Cache**

```yaml
path: node_modules
key: ${{ runner.os }}-deps-${{ hashFiles('package.json', 'bun.lock', 'patches/**') }}
```

#### **Build Artifacts Cache**

```yaml
path: |
  .svelte-kit
  .cloudflare/output
key: ${{ runner.os }}-build-${{ inputs.environment }}-${{ github.sha }}
```

#### **Test Results Cache**

```yaml
path: test-results
key: ${{ runner.os }}-test-${{ github.sha }}
```

## Deployment Environments

### Local Development

- **Database**: Local D1 via Miniflare
- **Secrets**: `.dev.vars` file
- **Public Vars**: `cloudflare.resources.jsonc` vars section
- **Domain**: `localhost:5173`

### Preview Environment

- **Worker**: `hype-preview`
- **Database**: `hype-db-preview`
- **Domain**: `preview.hype.hk`
- **Purpose**: Integration testing and stakeholder review

### Production Environment

- **Worker**: `hype-prod`
- **Database**: `hype-db-prod`
- **Domain**: `hype.hk`
- **Purpose**: Live application

## Security Model

### Secret Management

1. **Never in Git**: Secrets never committed to repository
2. **Environment Isolation**: Separate secrets per environment
3. **Least Privilege**: Secrets only accessible to authorized workflows
4. **Rotation Ready**: Easy to update via `cf workers secrets update`

### Guest Accounts and Transactional Email

- Onboard `hype.hk` for Cloudflare Email Sending before enabling email/password flows.
  In the Cloudflare dashboard, open **Compute & AI → Email Service → Email Sending**,
  first ensure the account has an Email Service plan, then choose **Onboard Domain**,
  select `hype.hk`, and let Cloudflare add the bounce MX, SPF, DKIM, and DMARC records.
  Alternatively, use the Cloudflare dashboard or the current Email Service API with an
  API token that can manage Email Sending and DNS for the zone; the pinned Wrangler
  release does not provide the `email sending enable`, `list`, or `dns get` commands.
  DNS verification may take several minutes. Review the resulting DMARC policy against
  the domain's existing Google Workspace mail flow before making it stricter.
- The Worker binding is `EMAIL` in every environment and requires no email API key.
  `AUTH_EMAIL_FROM` is the non-secret verified sender `account@hype.hk` in local,
  preview, and production configuration.
- Configure the Google and Facebook OAuth ID/secret pairs together. WeChat remains
  disabled until explicit provider flags and complete credentials are added.
- Run `bun run auth:secrets:configure` after CF authentication is configured. The script
  securely prompts for `AUTH_SECRET`, `AUTH_GOOGLE_ID`, and `AUTH_GOOGLE_SECRET` for
  preview and production. It generates a different `ANONYMOUS_CLEANUP_TOKEN` for each
  environment and uploads the same value to the app and maintenance-scheduler Workers
  without printing or storing it. Pass `preview` or `production` to configure only one
  environment.
- Provision a separate `SCHEDULER_SECRET` in each maintenance-scheduler environment and
  use it as the Bearer credential for manual `POST /run` requests; it must never be
  reused as the application or cleanup token.
- The maintenance-scheduler Worker refreshes map renders hourly and runs the
  authenticated guest cleanup daily at 03:15 UTC by posting to
  `/api/maintenance/anonymous-cleanup`. Cleanup removes only guest users older than 45
  days with no unexpired session and logs aggregate counts without deleted identifiers.
- The scheduler environments deploy as `hype-scheduler-preview` and
  `hype-scheduler-production`. After confirming its cron triggers and logs, remove the
  superseded `hype-render-scheduler-*` Workers in the Cloudflare dashboard to prevent
  duplicate hourly render refreshes.

### Access Control

1. **Branch Protection**: Enforced workflow prevents bypassing
2. **Environment Gates**: GitHub environments control deployment access
3. **Audit Trail**: All changes tracked through Git and GitHub Actions

### Build Security

1. **Immutable Artifacts**: Same build promoted across environments
2. **Verified Builds**: Only tested builds reach production
3. **Dependency Pinning**: Locked dependency versions via `bun.lockb`

This deployment strategy ensures a secure, efficient, and reliable pipeline that scales
with the team and maintains high confidence in production deployments.

# Infrastructure

## Table of Contents

- [Overview](#overview)
- [Technology Stack](#technology-stack)
- [Setup Instructions](#setup-instructions)
  - [1. Prerequisites](#1-prerequisites)
  - [2. Create Cloudflare Resources](#2-create-cloudflare-resources)
  - [3. Configure Database IDs](#3-configure-database-ids)
  - [4. Run Initial Database Migrations](#4-run-initial-database-migrations)
  - [5. Configure GitHub Secrets](#5-configure-github-secrets)
  - [6. Environment Variables](#6-environment-variables)
  - [7. Upload Secrets](#7-upload-secrets)
  - [8. Google OAuth](#8-google-oauth)

## Overview

This project is deployed on Cloudflare's edge computing platform with a build promotion
strategy. For detailed information about deployment workflows, CI/CD pipeline, and
environment variables, see [Deployment.md](./Deployment.md). For architectural details,
see [Architecture.md](./Architecture.md).

## Technology Stack

- **Runtime**: Cloudflare Workers with Node.js compatibility
- **Framework**: SvelteKit with Cloudflare adapter
- **Database**: Cloudflare D1 (SQLite-based)
- **ORM**: Drizzle
- **Build Tool**: Vite
- **Local Runtime**: Bun
- **Version Management**: Changesets
- **CI/CD**: GitHub Actions

## Setup Instructions

### 1. Prerequisites

Ensure you have:

- Cloudflare account with Workers access
- GitHub repository with appropriate permissions
- Repository dependencies installed with `bun install --frozen-lockfile`
- Bun runtime installed

### 2. Create Cloudflare Resources

Use the Cloudflare dashboard to provision `hype-db-preview` and `hype-db-prod` only when
bringing up a new account. Existing deployments reuse their database IDs.

### 3. Configure Database IDs

In `cloudflare.resources.jsonc`, set the `database_id` for the `DB` binding under
`env.preview.d1_databases` and `env.production.d1_databases`. Keep the local ID
unchanged so development continues to open the existing Miniflare database.

### 4. Run Initial Database Migrations

Use the checked migrations in [Deployment](Deployment.md) for the selected target. Run
`bun run db:migration:run:cf:preview` for preview or `bun run db:migration:run:cf:prod`
for production.

### 5. Configure GitHub Secrets

In your GitHub repository, add Cloudflare credentials in `prod` and `preview`
[environments](https://github.com/tijptjik/hype/settings/environments/):

```
CLOUDFLARE_API_TOKEN=your_cloudflare_api_token
CLOUDFLARE_ACCOUNT_ID=your_cloudflare_account_id
```

Then add the other secrets the build relies on. See `.dev.vars.production` and
`.dev.vars.preview` for the keys and values.

### 6. Environment Variables

Public environment variables are configured in `cloudflare.resources.jsonc` and read at
runtime. Configure public values in each environment's `vars` object. Keep credentials
outside the inventory.

### 7. Upload Secrets

Use `bun run auth:secrets:configure preview` or
`bun run auth:secrets:configure production` for authentication and the shared cleanup
token. Configure other required bindings on the corresponding Worker with
`cf workers secrets update`. See [Deployment](Deployment.md).

### 8. Google OAuth

Visit the
[Google Cloud Console](https://console.cloud.google.com/auth/clients/234870059065-fb1jvv6e72jb7ogtd755424bjm8pqgij.apps.googleusercontent.com?inv=1&invt=Abz-Pg&project=hypehk)
and add `{https://domain.tld}` to the Authorized JavaScript origins and
`{https://domain.tld/api/auth/callback/google}` to the Authorized redirect URIs.

## Workers

For the asynchronous map preview pipeline, bucket layout, and provisioning commands, see
[Map-Preview-Infrastructure.md](./Map-Preview-Infrastructure.md).

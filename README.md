# HYPE

![Release](https://img.shields.io/github/v/release/tijptjik/hype)
![Status](https://github.com/tijptjik/hype/actions/workflows/deploy.yml/badge.svg?branch=main)
![License](https://img.shields.io/github/license/tijptjik/hype)

![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)
![Svelte](https://img.shields.io/badge/Svelte-FF3E00?style=for-the-badge&logo=svelte&logoColor=white)
![SvelteKit](https://img.shields.io/badge/SvelteKit-FF3E00?style=for-the-badge&logo=svelte&logoColor=white)
![Drizzle](https://img.shields.io/badge/Drizzle-C5F74F?style=for-the-badge&logo=drizzle&logoColor=black)
![Zod](https://img.shields.io/badge/zod-%233068b7.svg?style=for-the-badge&logo=zod&logoColor=white)
![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)
![Cloudflare](https://img.shields.io/badge/Cloudflare-F38020?style=for-the-badge&logo=cloudflare&logoColor=white)
![TailwindCSS](https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white)

Journey through Hong Kong

## Development

![Code Style](https://img.shields.io/badge/code_style-biome-60a5fa.svg?style=for-the-badge)
![Commitizen](https://img.shields.io/badge/commitizen-friendly-brightgreen.svg?style=for-the-badge)
![Changesets](https://img.shields.io/badge/Changesets-enabled-green?style=for-the-badge)

See [Contribution](CONTRIBUTING.md) docs.

## Commands

See [package.json](package.json) for available commands, and run them with bun.

For the dev environment

```sh
bun run ...
```

- `dev`:
  `local compute + local queues + remote R2 (local-stage uploads land in \`hype-assets-raw-dev\`,
  derived assets in \`hype-assets-dev\`)`
- `dev:local`: `local compute + local queues + local R2 simulation`
- `dev:asset-service:local`:
  `local asset worker code + remote R2 bindings from \`workers/asset-service/cloudflare.resources.jsonc\``
- `dev:asset-service:simulated`:
  `local asset worker code + local R2 simulation from \`workers/asset-service/cloudflare.resources.local.jsonc\``
- `dev:cf:preview`:
  `local compute + preview remote D1/R2 + local preview queue simulation`
- `dev:cf:prod`: `local compute + prod remote D1/R2 + local prod queue simulation`

Run `bun run dev:asset-service:local` alongside the app for revision-backed image
editors. They call the asset Worker's private `ImageRevisionTransformer` entrypoint
through a local service binding. `dev:asset-service:remote` serves ordinary asset URLs
but does not register that local entrypoint, so revision images return 503 even when
their original files load successfully. The local command still uses remote R2 bindings.

## Database Management

See [Database](docs/Database.md) docs.

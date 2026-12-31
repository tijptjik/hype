#!/usr/bin/env bash
# Long-lived servers use a separate memory scope without the validation lock.
set -euo pipefail
if command -v dev-server >/dev/null 2>&1; then
    # Keep the managed Vite identity, arguments, admission and memory limits intact.
    # Helpers must start inside the admitted scope, never on a reuse or CI launch.
    if [[ ${1:-} == vite && ${2:-} == dev && -z ${CLOUDFLARE_ENV:-} && ${SVELTE_ADAPTER:-} != static && ${CI:-} != true && ${CI:-} != 1 ]]; then
        shift
        exec dev-server "$PWD/scripts/dev/bin/vite" "$@"
    fi
    exec dev-server "$@"
elif [[ ${CI:-} == true || ${CI:-} == 1 ]]; then
    exec "$@"
fi
echo 'Install Dotjik dev-server before running local development servers.' >&2
exit 69

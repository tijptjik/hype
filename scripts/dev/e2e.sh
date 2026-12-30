#!/usr/bin/env bash
# Select managed Playwright cases without starting another server or browser locally.
set -euo pipefail
suite=$1
shift
case "$suite" in
  hype) root=tests/e2e ;;
  recorder) root=apps/recorder/tests/e2e ;;
  *) exit 64 ;;
esac
usage() {
  echo "Usage: bun run e2e[:recorder] [directory | spec ...] [-g REGEX] [--list] [--all] [--port PORT] [--max-failures N]"
}
fail() { echo "$1" >&2; usage >&2; exit 64; }
port=4173
failures=1
list=false
all=false
filters=()
while (( $# )); do
  case "$1" in
    --help|-h) usage; exit 0 ;;
    --list) list=true ;;
    --all) all=true ;;
    --port) port=${2:?Missing port}; shift ;;
    --max-failures) failures=${2:?Missing failure count}; shift ;;
    -g|--grep) filters+=(-g "${2:?Missing title or tag}"); shift ;;
    -*) fail "Unknown option: $1" ;;
    *)
      # Playwright treats paths as regexes. Anchor them so sign-in cannot match pending-sign-in.
      name=${1#"$root"/}
      name=${name%/}
      [[ $name =~ ^[a-zA-Z0-9_./-]+$ && $name != *..* && $name != /* ]] || fail "Invalid path: $1"
      if [[ -d $root/$name && $name != . ]]; then
        filters+=("/$root/${name//./\\.}/")
      else
        path=$root/$name
        if [[ -f $path.spec.ts ]]; then path+=.spec.ts
        elif [[ -f $path.spec.mjs ]]; then path+=.spec.mjs
        fi
        [[ -f $path && $path =~ \.spec\.(mjs|ts)$ ]] || fail "Unknown spec: $1"
        filters+=("/${path//./\\.}$")
      fi ;;
  esac
  shift
done
[[ $port =~ ^[1-9][0-9]{0,4}$ && $port -le 65535 && $failures =~ ^[0-9]+$ ]] || fail 'Invalid port or failure count'
if ! $all && ! $list && (( ! ${#filters[@]} )); then fail 'Select a spec, directory or title, or explicitly use --all'; fi
playwright=(bun x playwright test --config .dotjik-runner/playwright.config.mjs --max-failures "$failures" "${filters[@]}")
env_args=(env "DEV_RUNNER_TEST_DIR=$root")
if $list; then
  # Discovery needs the injected config but no tunnel, browser or Recorder build.
  exec dev-remote test "${env_args[@]}" "${playwright[@]}" --list
fi
runner=(dev-remote --port "$port" chrome "${env_args[@]}")
if [[ $suite == recorder ]]; then
  # Generate ignored outputs once per selected batch. Keep selectors as literal argv.
  exec "${runner[@]}" bash -ec '
    bun run i18n:build
    bun x svelte-kit sync
    (cd apps/recorder && bun x svelte-kit sync && bun run build)
    exec "$@"
  ' recorder "${playwright[@]}"
fi
exec "${runner[@]}" "${playwright[@]}"

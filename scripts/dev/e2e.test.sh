#!/usr/bin/env bash
# Exercise the CLI locally with an argv recorder. No runner submission or browser launch.
set -euo pipefail
mock=$(mktemp -d)
trap 'unlink "$mock/dev-remote"; rmdir "$mock"' EXIT
cat > "$mock/dev-remote" <<'MOCK'
#!/usr/bin/env bash
printf '%s\n' "$@"
MOCK
chmod +x "$mock/dev-remote"
export PATH="$mock:$PATH"
[[ $(command -v dev-remote) == "$mock/dev-remote" ]]
run_selector() { bash scripts/dev/e2e.sh "$@"; }
for input in '' 'unknown' '../tests' '--workers' '.'; do
  if run_selector hype "$input" >/dev/null 2>&1; then exit 1; fi
done
if run_selector hype >/dev/null 2>&1; then exit 1; fi
batch=$(run_selector hype station/startup system-tasks/queue -g '390px|filters' --port 4300)
grep -Fxq '/tests/e2e/station/startup\.spec\.mjs$' <<<"$batch"
grep -Fxq '/tests/e2e/system-tasks/queue\.spec\.mjs$' <<<"$batch"
grep -Fxq '390px|filters' <<<"$batch"
grep -Fxq 4300 <<<"$batch"
grep -Fxq '/tests/e2e/station/' <<<"$(run_selector hype station)"
recorder=$(run_selector recorder sign-in)
grep -Fxq 'DEV_RUNNER_TEST_DIR=apps/recorder/tests/e2e' <<<"$recorder"
grep -Fxq '/apps/recorder/tests/e2e/sign-in\.spec\.ts$' <<<"$recorder"
grep -Fq 'bun run build' <<<"$recorder"
listing=$(run_selector recorder --list)
[[ $listing == test$'\n'* && $listing != *build* && $listing != *chrome* ]]
grep -Fxq 'chrome' <<<"$(run_selector hype --all)"

#!/usr/bin/env bash
# Reuse an independently managed asset worker. Never signal a port owner.
set -eu
cd workers/asset-service
port=8790
status=
child=
cleanup() {
    trap - EXIT INT TERM HUP
    if [[ -n $child ]]; then
        kill -TERM "$child" 2>/dev/null || true
        wait "$child" 2>/dev/null || true
    fi
}
trap cleanup EXIT
trap 'exit 130' INT TERM HUP
while true; do
    if health=$(curl -q --noproxy '*' --silent --max-time 2 "http://127.0.0.1:$port/health"); then
        if [[ $health == '{"ok":true,"environment":"local"}' ]]; then
            if [[ $status != ready ]]; then echo "[assets] Reusing local asset service on $port"; fi
            status=ready
        else
            if [[ $status != occupied ]]; then echo "[assets] Unexpected listener on $port. Leaving it alone." >&2; fi
            status=occupied
        fi
    else
        # Match dev:asset-service:simulated. Strict port protects against racing listeners.
        status=starting
        ../../node_modules/.bin/vite dev --config ../../scripts/cloud/standalone.vite.ts \
            --host 127.0.0.1 --port "$port" --strictPort --mode simulated &
        child=$!
        wait "$child" || echo '[assets] Local worker stopped. Retrying in 15 seconds.' >&2
        child=
    fi
    # Recheck if an independent service goes away while Vite remains up.
    sleep 15 &
    child=$!
    wait "$child"
    child=
done

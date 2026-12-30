#!/usr/bin/env bash
# Report intervals only within one host's clock. Worker records are optional on older Li installs.
set -euo pipefail
[[ $# == 1 && $1 =~ ^job-[a-zA-Z0-9]+$ ]] || { echo 'Usage: bun run e2e:timings JOB_ID' >&2; exit 64; }
job=${XDG_STATE_HOME:-$HOME/.local/state}/dev-runner/results/$1
[[ -f $job/source && $(< "$job/source") == "$PWD" ]] || { echo 'No such job for this checkout' >&2; exit 1; }
awk '
  { t[$2]=$1; last=$2 }
  END {
    if ("upload" in t) print "Prepare", t["upload"]-t["prepare"] "s"
    if ("uploaded" in t) print "Upload", t["uploaded"]-t["upload"] "s"
    if ("worker-returned" in t) print "Worker including queue and transport", t["worker-returned"]-t["uploaded"] "s"
    if ("retrieval-finished" in t) {
      print "Retrieve", t["retrieval-finished"]-t["worker-returned"] "s"
      print "Total", t["retrieval-finished"]-t["created"] "s"
    } else print "Last recorded phase", last
  }
' "$job/submission-phases.txt"
if [[ -f $job/artifacts/phases.txt ]]; then
  awk '
    { t[$2]=$1 }
    $2=="admitted" { print "Queue", $1-t["queued"] "s", $3 }
    $2=="checking" && "installing" in t { print "Install", $1-t["installing"] "s" }
    $2=="finished" && "checking" in t { print "Check", $1-t["checking"] "s" }
  ' "$job/artifacts/phases.txt"
elif [[ -f $job/runner.log ]]; then
  awk '/queued for [0-9]+s/ { waitTime=$5 } END { if (waitTime) print "Queue at least", waitTime }' "$job/runner.log"
fi

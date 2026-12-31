#!/usr/bin/env bash
# Many people scanning at the same time, against stage. Read docs/carga.md first.
#   run.sh here     rehearses on this computer; before, `npm run up`
#   run.sh stage    fills, measures, removes everything and compares with what there was
#   run.sh clean    only removes, if the connection was lost
set -euo pipefail
umask 077
cd "$(dirname "$0")"
mode=${1:-}
[[ $mode == here || $mode == stage || $mode == clean ]] || { echo 'run.sh here | stage | clean'; exit 1; }
work=$(mktemp -d)
filled='' port='' watcher=''

if [[ $mode == here ]]; then
  local_compose() { docker compose --progress quiet --env-file ../../../.env -f ../../compose.yaml "$@"; }
  # tool <script> [options]: inside the image of the API, with the owner connection.
  tool() {
    local script=$1
    shift
    local_compose run --rm -T "$@" prepare node --input-type=module - <"$script"
  }
  # shellcheck disable=SC2329 # `finish` calls it.
  files() { local_compose exec -T api env | grep '^FILES_' | sed 's/^/-e /' | tr '\n' ' '; }
  address=http://localhost:$(grep '^WEB_PORT=' ../../../.env | cut -d= -f2)
else
  export AWS_PROFILE=${AWS_PROFILE:-radarepp} AWS_REGION=us-east-1 AWS_PAGER=''
  instance=radarepp-stage
  address=https://stage.radarepp.com
  server() {
    ssh -i "$work/key" -o IdentitiesOnly=yes -o UserKnownHostsFile="$work/known" \
      -o StrictHostKeyChecking=yes -o ConnectTimeout=20 -o ServerAliveInterval=15 \
      "$(jq -r .username "$work/access.json")@$(jq -r .ipAddress "$work/access.json")" "$@"
  }
  # The key of the owner never leaves the server.
  tool() {
    local script=$1
    shift
    server "sudo bash -c 'cd /opt/radarepp/current && source common.sh && compose run --rm -T $* prepare node --input-type=module -'" <"$script"
  }
  # shellcheck disable=SC2329 # `finish` calls it.
  files() { echo '-e FILES_BUCKET=radarepp-stage-files -e FILES_REGION=us-east-1'; }
fi

# shellcheck disable=SC2329 # The trap calls it.
finish() {
  local code=$?
  set +e
  if [[ -n $watcher ]]; then
    kill "$watcher"
    wait "$watcher" 2>/dev/null
  fi
  if [[ -n $filled ]]; then
    [[ $mode == clean ]] || tool counts.mjs -e SAVED=1 | jq -r '"scans saved: \(.saved)"'
    for _ in 1 2 3; do
      # shellcheck disable=SC2046
      if tool clean.mjs $(files); then break; fi
      sleep 10
    done
    tool counts.mjs >"$work/after.json"
    if [[ $mode == clean ]]; then
      jq -r '"rows of the test that are left: \([.tables[][1]] | add)"' "$work/after.json"
    elif cmp -s "$work/before.json" "$work/after.json"; then
      echo 'The rest is as it was'
    else
      # Someone may have used stage meanwhile.
      echo 'NOT AS BEFORE:' && diff <(jq . "$work/before.json") <(jq . "$work/after.json")
    fi
  fi
  if [[ -n $port ]]; then
    aws lightsail close-instance-public-ports --instance-name "$instance" --port-info "$port" >/dev/null &&
      echo 'The entrance of the server is closed'
  fi
  rm -rf "$work"
  exit "$code"
}
trap finish EXIT

if [[ $mode != here ]]; then
  port="fromPort=22,toPort=22,protocol=tcp,cidrs=$(curl -fsS https://checkip.amazonaws.com)/32"
  aws lightsail open-instance-public-ports --instance-name "$instance" --port-info "$port" >/dev/null
  aws lightsail get-instance-access-details --instance-name "$instance" --protocol ssh \
    --query accessDetails >"$work/access.json"
  jq -r .privateKey "$work/access.json" >"$work/key"
  jq -r .certKey "$work/access.json" >"$work/key-cert.pub"
  jq -r '. as $a | .hostKeys[] | "\($a.ipAddress) \(.algorithm) \(.publicKey)"' \
    "$work/access.json" >"$work/known"
  for _ in 1 2 3; do
    if server true; then break; fi
    sleep 5
  done
fi
if [[ $mode == clean ]]; then
  filled=yes
  exit
fi

tool counts.mjs >"$work/before.json"
if ! jq -e '[.tables[][1]] | add == 0' "$work/before.json" >/dev/null; then
  echo 'There is something of an earlier test. Run: run.sh clean'
  exit 1
fi
filled=yes
tool fill.mjs >"$work/fill.json"
if [[ $mode == stage ]]; then
  while server "echo \"\$(date -u +%T) load \$(cut -d' ' -f1 /proc/loadavg), \$(free -m | awk '/Mem/ {print \$7}') MB free, \$(sudo docker stats --no-stream --format '{{.Name}} {{.CPUPerc}} {{.MemUsage}}' | grep -E 'api|web' | tr '\n' ';')\""; do
    sleep 3
  done >"$work/server.log" 2>/dev/null &
  watcher=$!
fi
code=0
node measure.mjs "$address" "$work/fill.json" || code=$?
if [[ $mode == stage ]]; then
  echo 'The server, while it worked:' && cat "$work/server.log"
fi
exit "$code"

#!/usr/bin/env bash
# Starts the version of this folder. If it does not answer, the one before comes back.
# The database does not go back: a migration must also work with the version before it.
set -euo pipefail
source "$(dirname "$0")/common.sh"

start() { compose_in "$1" up --detach --wait --wait-timeout 90; }

previous=$(readlink "$base/current" || true)
if compose pull --quiet --policy missing && compose run --rm -T prepare && start "$release"; then
  ln -sfn "$release" "$base/current"
  echo "Running: $(basename "$release")"
  exit
fi

# Kept here: what a publication prints can be read by anyone.
failed=$base/failed-$(basename "$release").log
(umask 077 && compose logs --tail 200 api >"$failed" 2>&1) || true
echo "Its records are on the server: $failed"
if [[ -n $previous ]]; then
  start "$previous"
  echo "It did not start. Back to: $(basename "$previous")"
else
  echo 'It did not start, and there is no version before it.'
fi
exit 1

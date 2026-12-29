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

compose logs --tail 40 api || true
if [[ -n $previous ]]; then
  start "$previous"
  echo "It did not start. Back to: $(basename "$previous")"
else
  echo 'It did not start, and there is no version before it.'
fi
exit 1

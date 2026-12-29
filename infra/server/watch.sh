#!/usr/bin/env bash
# Every 15 minutes: errors of the system and room in the disk. It counts them and never sends them.
set -euo pipefail
source "$(dirname "$0")/common.sh"

errors=$(compose logs --no-log-prefix --since 15m api 2>&1 | grep -c ' ERROR ' || true)
if ((errors > 0)); then alert "$errors errores en los últimos 15 minutos"; fi
used=$(df -P "$base" | awk 'END { print $5 + 0 }')
if ((used > 85)); then alert "el disco del servidor está al $used %"; fi

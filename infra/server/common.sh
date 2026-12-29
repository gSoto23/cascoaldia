# shellcheck shell=bash
# Each version has its own folder: /opt/radarepp/releases/<version>.
release=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)
base=$(dirname "$(dirname "$release")")

# compose_in <folder of a version> <arguments of docker compose>
compose_in() {
  local version=$1
  shift
  # REHEARSAL adds what AWS puts on the real server.
  VERSION=$(basename "$version") docker compose --progress quiet --env-file "$base/.env" \
    -f "$version/compose.yaml" ${REHEARSAL:+-f "$REHEARSAL"} "$@"
}
compose() { compose_in "$release" "$@"; }
alert() { compose run --rm -T alert "$@"; }

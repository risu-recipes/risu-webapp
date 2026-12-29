#!/bin/sh
# Runs packaging/docker.sh the way people do, piped into sh, with an image that was just built instead of the published
# one: a first install, a second run, and the cases it has to refuse.
# Usage: test-docker-install.sh <image>
set -eu

image="$1"
script="$(pwd)/packaging/docker.sh"
work="$(mktemp -d)"
dir="$work/risu-install-test-$$"
port="${TEST_PORT:-3000}"

if docker container inspect risu >/dev/null 2>&1; then
  echo "::error::There already is a container called risu"
  rm -rf "$work"
  exit 1
fi
cleanup() {
  [ ! -e "$dir/compose.yaml" ] || (cd "$dir" && docker compose down --volumes >/dev/null 2>&1) || true
  docker image rm ghcr.io/risu-recipes/risu-webapp:0.0.0-test >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

# Stands in front of the real docker: pulling a version "downloads" the image under test
real="$(command -v docker)"
mkdir "$work/bin"
cat >"$work/bin/docker" <<WRAPPER
#!/bin/sh
if [ "\$1 \$2" = "compose pull" ]; then
  [ ! -e "$work/offline" ] || { echo "no network" >&2; exit 1; }
  exec "$real" tag "$image" ghcr.io/risu-recipes/risu-webapp:0.0.0-test
fi
exec "$real" "\$@"
WRAPPER
chmod +x "$work/bin/docker"
PATH="$work/bin:$PATH"

check() { echo "== $*"; }
die() { echo "::error::$*"; exit 1; }
run() { sh -s -- "$@" <"$script"; }

check "refuses wrong options"
if run --dir "$dir" --port 80a; then die "It took a wrong port"; fi
if run --dir "$dir" --public-url https://example.com/recipes; then die "It took an address with a path"; fi
if run --dir "$dir" --version '1.0.0
evil: yes'; then die "It took a version with a second line"; fi

check "a failed download leaves nothing behind"
touch "$work/offline"
if run --dir "$dir" --port "$port"; then die "It says it worked"; fi
[ ! -e "$dir/compose.yaml" ] || die "compose.yaml is still there"
rm "$work/offline"

check "a fresh install"
run --dir "$dir" --port "$port" --version 0.0.0-test --public-url "http://localhost:$port/" | tee "$work/out"
grep -q "Risu runs at http://localhost:$port" "$work/out" || die "It does not say where Risu runs"
curl -fsS "http://localhost:$port/" | grep -q '<div id="root"' || die "The web app is not served"

check "a second run keeps the settings and the data"
before="$(cat "$dir/compose.yaml")"
docker exec risu touch /data/kept
run --dir "$dir" --port 4999
[ "$(cat "$dir/compose.yaml")" = "$before" ] || die "It changed compose.yaml"
docker exec risu test -e /data/kept || die "The data is gone"

check "refuses a container from elsewhere and a foreign compose file"
if run --dir "$work/other"; then die "It installed a second Risu"; fi
mkdir "$work/foreign" && echo "services: {}" >"$work/foreign/compose.yaml"
if run --dir "$work/foreign"; then die "It touched something else"; fi

echo "The script installed Risu and ran a second time"

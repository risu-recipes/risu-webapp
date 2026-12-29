#!/bin/sh
# Installs Risu with Docker, or updates it. risu-recipes.org/install.sh leads here:
#   curl -fsSL https://raw.githubusercontent.com/risu-recipes/risu-webapp/main/packaging/docker.sh | sh
# It writes a compose.yaml into ~/risu and starts it. The data is in a volume Docker manages. Plain sh, as people pipe
# it into whatever their system has.
set -eu

public_url=""
port="3000"
dir="${HOME:-.}/risu"
version="latest"

usage() {
  cat <<'TEXT'
Usage: curl -fsSL https://raw.githubusercontent.com/risu-recipes/risu-webapp/main/packaging/docker.sh | sh -s -- [options]

  --public-url URL   the address people open, such as https://recipes.example.com
                     (default: http://<address of this machine>:<port>)
  --port N           the port on this machine (default: 3000)
  --dir FOLDER       where compose.yaml goes (default: ~/risu)
  --version X.Y.Z    this version instead of the newest one

They only count for the first install. After that, change compose.yaml. Run it again to update Risu.
TEXT
}

say() { printf '\033[1m%s\033[0m\n' "$*"; }
fail() {
  printf '\033[31mError:\033[0m %s\n' "$*" >&2
  exit 1
}

parse_options() {
  while [ $# -gt 0 ]; do
    case "$1" in
      -h | --help)
        usage
        exit 0
        ;;
      --public-url | --port | --dir | --version)
        [ $# -ge 2 ] && [ -n "$2" ] || fail "$1 needs a value"
        case "$1" in
          --public-url) public_url="${2%/}" ;;
          --port) port="$2" ;;
          --dir) dir="$2" ;;
          --version) version="${2#v}" ;;
        esac
        shift 2
        ;;
      *)
        usage >&2
        fail "Unknown option $1"
        ;;
    esac
  done
  # All three go into compose.yaml; the app takes no path in its address
  matches "$port" '[0-9]{1,5}' || fail "--port must be a number"
  matches "$version" 'latest|[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.]+)?' || fail "--version must look like 1.0.0"
  [ -z "$public_url" ] || matches "$public_url" 'https?://([A-Za-z0-9._-]+|\[[0-9A-Fa-f:]+\])(:[0-9]+)?' ||
    fail "--public-url must be an address such as https://recipes.example.com, without a path"
}

# The whole text, not one of its lines
matches() {
  [ "$(printf '%s' "$1" | tr -d '\n')" = "$1" ] && printf '%s\n' "$1" | grep -qxE "$2"
}

check_docker() {
  command -v docker >/dev/null 2>&1 || fail "Docker is missing. Install it first: https://docs.docker.com/engine/install/"
  docker info >/dev/null 2>&1 ||
    fail "Docker does not answer. Either it is not running, or your user may not use it. In that case run the command again with 'sudo sh' instead of 'sh' at its end"
  docker compose version >/dev/null 2>&1 || fail "The Docker Compose plugin is missing: https://docs.docker.com/compose/install/"
}

# The address in the local network that leads outside, so not one of Docker's own networks
own_address() {
  address=""
  if command -v ip >/dev/null 2>&1; then
    address="$(ip -4 route get 1.1.1.1 2>/dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p' | head -n 1)"
  elif command -v ipconfig >/dev/null 2>&1; then
    address="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true)"
  fi
  printf '%s' "${address:-localhost}"
}

write_compose() {
  cat >"$dir/compose.yaml" <<TEXT
services:
  risu:
    image: ghcr.io/risu-recipes/risu-webapp:$version
    container_name: risu
    ports:
      - "$port:3000"
    volumes:
      - risu-data:/data
    environment:
      # The address people open. Sign-in works only there
      RISU_SERVER_PUBLIC_URL: $public_url
    restart: unless-stopped

volumes:
  risu-data:
TEXT
}

# In a subshell, and without the input: when piped into sh, that is the rest of this script
compose() { (cd "$dir" && docker compose "$@" </dev/null); }

# The first start after an update also migrates the database, which can take a while with many recipes
wait_until_up() {
  attempt=0
  while [ "$attempt" -lt 120 ]; do
    attempt=$((attempt + 1))
    if compose exec -T risu bun /app/api/src/cli/healthcheck.ts >/dev/null 2>&1; then
      return
    fi
    sleep 1
  done
  compose logs --tail 30 risu >&2 || true
  fail "Risu does not answer. The log above says why"
}

existing_compose() {
  for name in compose.yaml compose.yml docker-compose.yaml docker-compose.yml; do
    [ ! -e "$dir/$name" ] || printf '%s' "$dir/$name"
    [ ! -e "$dir/$name" ] || return 0
  done
}

update() {
  # The folder's name is an ordinary one, so it could hold something else
  grep -q 'risu-recipes/risu-webapp' "$1" || fail "$1 is not Risu's. Pick another folder with --dir"
  say "Updating Risu in $dir"
  compose pull || fail "Could not download Risu. It was left as it is"
  compose up -d || fail "Docker could not start Risu. The message above says why"
  wait_until_up
  say "Risu is up to date and runs"
  echo "$1 stayed as it is."
}

install() {
  if docker container inspect risu >/dev/null 2>&1; then
    fail "There already is a container called risu, and it was not started from $dir. Use --dir with the folder of its compose.yaml to update it"
  fi
  [ -n "$public_url" ] || public_url="http://$(own_address):$port"
  mkdir -p "$dir" || fail "Could not create $dir"
  # Full path, for the messages
  dir="$(cd "$dir" && pwd)"
  say "Installing Risu in $dir"
  write_compose
  # Without the file, a second try is a first install again
  if ! compose pull; then
    rm -f "$dir/compose.yaml"
    fail "Could not download Risu. Nothing was installed"
  fi
  if ! compose up -d; then
    compose down >/dev/null 2>&1 || true
    rm -f "$dir/compose.yaml"
    fail "Docker could not start Risu. The message above says why. If the port is taken, pick another one with --port"
  fi
  wait_until_up
  say "Risu runs at $public_url"
  cat <<TEXT
Open it now: the first account becomes the admin.
Sign-in works only at this address. To change it, edit $dir/compose.yaml, then run: docker compose up -d
To update Risu, run this script again.
TEXT
}

main() {
  parse_options "$@"
  check_docker
  file="$(existing_compose)"
  if [ -n "$file" ]; then
    update "$file"
  else
    install
  fi
}

# Last, so a download that breaks off runs nothing
main "$@"

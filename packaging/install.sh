#!/usr/bin/env bash
# Installs Risu on Debian or Ubuntu without Docker, or updates it. Run as root:
#   bash -c "$(curl -fsSL https://raw.githubusercontent.com/risu-recipes/risu-webapp/main/packaging/install.sh)"
# The program is in /opt/risu and is replaced by an update; the data and config.yaml are in /var/lib/risu and stay.
set -euo pipefail

readonly repo="risu-recipes/risu-webapp"
readonly app_dir="/opt/risu"
readonly data_dir="/var/lib/risu"
readonly config="$data_dir/config.yaml"

version=""
archive=""
public_url=""
unpacked=""
system=""
work=""

usage() {
  cat <<'TEXT'
Usage: install.sh [options]

  --public-url URL   the address people open, such as https://recipes.example.com (first install only;
                     default: http://<address of this machine>:3000)
  --version X.Y.Z    this version instead of the newest one
  --archive FILE     install a downloaded risu-<version>-linux-<amd64|arm64>.tar.gz
  --system           update the packages of Debian or Ubuntu first
TEXT
}

say() { printf '\033[1m%s\033[0m\n' "$*"; }
fail() {
  printf '\033[31mError:\033[0m %s\n' "$*" >&2
  exit 1
}

parse_options() {
  while [[ $# -gt 0 ]]; do
    case "$1" in
      -h | --help)
        usage
        exit 0
        ;;
      --system)
        system="yes"
        shift
        ;;
      --public-url | --version | --archive | --unpacked)
        [[ $# -ge 2 && -n "$2" ]] || fail "$1 needs a value"
        case "$1" in
          --public-url) public_url="$2" ;;
          --version) version="${2#v}" ;;
          --archive) archive="$2" ;;
          --unpacked) unpacked="$2" ;;
        esac
        shift 2
        ;;
      *)
        usage >&2
        fail "Unknown option $1"
        ;;
    esac
  done
  # Goes into config.yaml between quotes; the app takes no path
  if [[ -n "$public_url" && ! "$public_url" =~ ^https?://[A-Za-z0-9.:_-]+/?$ && ! "$public_url" =~ ^https?://\[[0-9A-Fa-f:]+\](:[0-9]+)?/?$ ]]; then
    fail "--public-url must be an address such as https://recipes.example.com, without a path"
  fi
}

check_system() {
  [[ "$(id -u)" -eq 0 ]] || fail "Run this as root"
  [[ -d /run/systemd/system ]] || fail "Risu runs as a systemd service, and systemd is not running here"
  command -v dpkg >/dev/null || fail "This works on Debian and Ubuntu. On other systems use Docker"
  case "$(dpkg --print-architecture)" in
    amd64 | arm64) ;;
    *) fail "Risu exists for amd64 and arm64, and this is $(dpkg --print-architecture)" ;;
  esac
}

# Never stops to ask: a settings file somebody changed stays as it is
update_system() {
  say "Updating the packages of the system"
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq || fail "Could not read the package lists. Nothing was changed"
  apt-get dist-upgrade -y -qq -o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold ||
    fail "The packages could not be updated. Risu was left as it is"
  apt-get autoremove -y -qq
  apt-get clean
}

need_curl() {
  if ! command -v curl >/dev/null || [[ ! -e /etc/ssl/certs/ca-certificates.crt ]]; then
    say "Installing curl"
    apt-get update -qq
    DEBIAN_FRONTEND=noninteractive apt-get install -y -qq curl ca-certificates >/dev/null
  fi
}

# The newest release, a beta (0.x) included, but no release candidate (1.2.0-rc.1). GitHub's "latest" leaves betas out
newest_version() {
  local releases
  releases="$(curl -fsSL --retry 3 "https://api.github.com/repos/$repo/releases?per_page=50")" || fail "Could not ask GitHub for the newest version"
  grep -oE '"tag_name": *"v[0-9]+\.[0-9]+\.[0-9]+"' <<<"$releases" | grep -oE '[0-9]+\.[0-9]+\.[0-9]+' | sort -V | tail -n 1 || true
}

is_up() {
  "$app_dir/bin/risu" healthcheck >/dev/null 2>&1 && systemctl is-active --quiet risu
}

download() {
  local name url
  name="risu-$version-linux-$(dpkg --print-architecture).tar.gz"
  url="https://github.com/$repo/releases/download/v$version"
  say "Downloading Risu $version"
  curl -fL --retry 3 --progress-bar -o "$work/$name" "$url/$name" || fail "Could not download $url/$name"
  curl -fsSL --retry 3 -o "$work/SHA256SUMS" "$url/SHA256SUMS" || fail "Could not download the checksums"
  (cd "$work" && grep -F "  $name" SHA256SUMS | sha256sum --check --status -) || fail "The download is damaged: its checksum does not match. Try again"
  archive="$work/$name"
}

# --- The part below runs from the new version's own copy of this script, so an update can change it ---

create_user() {
  if ! id risu >/dev/null 2>&1; then
    useradd --system --user-group --home-dir "$data_dir" --no-create-home --shell /usr/sbin/nologin risu
  fi
  install -d -m 0700 -o risu -g risu "$data_dir"
}

own_address() {
  local address
  address="$(hostname -I | tr ' ' '\n' | grep -m 1 -E '^[0-9]+\.' || true)"
  printf '%s' "${address:-localhost}"
}

write_config() {
  if [[ -e "$config" ]]; then
    [[ -z "$public_url" ]] || say "Kept $config as it is; change server.public_url there"
    return
  fi
  local timezone
  timezone="$(readlink -f /etc/localtime | sed -n 's|^/usr/share/zoneinfo/||p')"
  [[ -n "$public_url" ]] || public_url="http://$(own_address):3000"
  umask 077
  cat >"$config" <<TEXT
# Settings of this server. After a change: systemctl restart risu
# All of them: https://github.com/$repo/blob/main/docs/configuration.md
server:
  # The address people open. Sign-in works only there
  public_url: "${public_url%/}"
  # The address of your reverse proxy, if there is one
  # trusted_proxies: ["192.168.1.2"]
  timezone: "${timezone:-UTC}"
TEXT
  chown risu:risu "$config"
}

replace_program() {
  # After a failed update .old is the last version that worked, so keep it instead of the broken one
  if [[ -d "$app_dir.old" ]] && ! is_up; then
    systemctl stop risu 2>/dev/null || true
    rm -rf "$app_dir"
  else
    systemctl stop risu 2>/dev/null || true
    rm -rf "$app_dir.old"
    [[ ! -e "$app_dir" ]] || mv "$app_dir" "$app_dir.old"
  fi
  mv "$unpacked" "$app_dir"
  install -m 0644 "$app_dir/risu.service" /etc/systemd/system/risu.service
  # Not /usr/local/bin: `pct exec` on a Proxmox host does not look there
  ln -sf "$app_dir/bin/risu" /usr/bin/risu
  systemctl daemon-reload
  systemctl enable --quiet risu
  systemctl start risu
}

# The first start after an update also migrates the database, which can take a while with many recipes
wait_until_up() {
  local _
  for _ in {1..120}; do
    if is_up; then
      return
    fi
    sleep 1
  done
  journalctl -u risu -n 30 --no-pager >&2 || true
  [[ ! -d "$app_dir.old" ]] || printf 'The version from before is still in %s.old, your data is in %s.\n' "$app_dir" "$data_dir" >&2
  fail "Risu does not answer. The log above says why"
}

set_up() {
  local before=""
  [[ ! -r "$app_dir/VERSION" ]] || before="$(cat "$app_dir/VERSION")"
  create_user
  write_config
  say "Starting Risu $(cat "$unpacked/VERSION")"
  replace_program
  wait_until_up
  rm -rf "$app_dir.old"

  local url
  url="$(sed -n 's/^ *public_url: *"\{0,1\}\([^"# ]*\).*/\1/p' "$config" | head -n 1)"
  if [[ -n "$before" ]]; then
    say "Risu $(cat "$app_dir/VERSION") runs (before: $before)"
    return
  fi
  say "Risu $(cat "$app_dir/VERSION") runs${url:+ at $url}"
  cat <<TEXT
Open it now: the first account becomes the admin.
Settings: $config   Update: risu update   Locked out: risu reset-admin
TEXT
}

main() {
  parse_options "$@"
  check_system
  if [[ -n "$unpacked" ]]; then
    set_up
    return
  fi

  [[ -z "$system" ]] || update_system

  # Beside the target, so the new version moves there in one step. /tmp may be small, as it is in memory on Debian 13
  work="$(mktemp -d "$app_dir.XXXXXX")"
  trap 'rm -rf "$work"' EXIT

  if [[ -z "$archive" ]]; then
    need_curl
    [[ -n "$version" ]] || version="$(newest_version)"
    [[ -n "$version" ]] || fail "There is no release yet"
    # The same version again repairs an install that does not run
    if [[ -r "$app_dir/VERSION" && "$(cat "$app_dir/VERSION")" == "$version" ]] && is_up; then
      say "Risu $version is already installed"
      return
    fi
    download
  fi

  [[ -r "$archive" ]] || fail "Cannot read $archive"
  tar -xzf "$archive" -C "$work" --no-same-owner || fail "Cannot unpack $archive"
  [[ -x "$work/risu/install.sh" ]] || fail "$archive is not a Risu archive"
  "$work/risu/bin/bun" --version >/dev/null 2>&1 || fail "This archive does not run here. Is it for another kind of processor?"
  "$work/risu/install.sh" --unpacked "$work/risu" ${public_url:+--public-url "$public_url"}
}

main "$@"

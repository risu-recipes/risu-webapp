#!/usr/bin/env bash
# Creates a Debian container with Risu on a Proxmox VE host. Run it in the shell of the host:
#   bash -c "$(curl -fsSL https://raw.githubusercontent.com/risu-recipes/risu-webapp/main/packaging/proxmox.sh)"
# Update Debian and Risu later with `update` in the container, or from the host with: pct exec <id> -- update
set -euo pipefail

readonly installer_url="https://raw.githubusercontent.com/risu-recipes/risu-webapp/main/packaging/install.sh"

ctid=""
hostname="risu"
storage=""
bridge="vmbr0"
ip="dhcp"
gateway=""
cores=2
memory=1024
disk=8
public_url=""
version=""
archive=""
work=""

usage() {
  cat <<'TEXT'
Usage: proxmox.sh [options]

  --id N             id of the container (default: the next free one)
  --hostname NAME    default: risu
  --storage NAME     where its disk goes (default: the storage with the most free space)
  --bridge NAME      default: vmbr0
  --ip CIDR          a fixed address such as 192.168.1.50/24, with --gateway (default: DHCP)
  --gateway IP
  --cores N          default: 2
  --memory MB        default: 1024
  --disk GB          default: 8
  --public-url URL   the address people open, such as https://recipes.example.com
                     (default: http://<address of the container>:3000)
  --version X.Y.Z    this version of Risu instead of the newest one
  --archive FILE     a downloaded risu-<version>-linux-<amd64|arm64>.tar.gz on this host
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
      --id | --hostname | --storage | --bridge | --ip | --gateway | --cores | --memory | --disk | --public-url | --version | --archive)
        [[ $# -ge 2 && -n "$2" ]] || fail "$1 needs a value"
        ;;&
      --id) ctid="$2" ;;
      --hostname) hostname="$2" ;;
      --storage) storage="$2" ;;
      --bridge) bridge="$2" ;;
      --ip) ip="$2" ;;
      --gateway) gateway="$2" ;;
      --cores) cores="$2" ;;
      --memory) memory="$2" ;;
      --disk) disk="$2" ;;
      --public-url) public_url="$2" ;;
      --version) version="$2" ;;
      --archive) archive="$2" ;;
      *)
        usage >&2
        fail "Unknown option $1"
        ;;
    esac
    shift 2
  done
}

check_host() {
  [[ "$(id -u)" -eq 0 ]] || fail "Run this as root, in the shell of the Proxmox host"
  command -v pct >/dev/null || fail "This is not a Proxmox VE host"
  [[ -z "$archive" || -r "$archive" ]] || fail "Cannot read $archive"
  [[ "$ip" == "dhcp" || "$ip" == */* ]] || fail "--ip needs the size of the network too, such as 192.168.1.50/24"
  [[ "$ip" == "dhcp" || -n "$gateway" ]] || fail "--ip needs --gateway"
}

# The active storage with the most free space that takes this kind of content (rootdir, vztmpl)
storage_for() {
  pvesm status --content "$1" | awk 'NR > 1 && $3 == "active" { print $6, $1 }' | sort -rn | awk 'NR == 1 { print $2 }'
}

# Prints the template's volume, downloading it first when it is not there
debian_template() {
  local store name
  store="$(storage_for vztmpl)"
  [[ -n "$store" ]] || fail "No storage takes container templates. Allow it in Datacenter > Storage"
  pveam update >/dev/null || true
  name="$(pveam available --section system | awk -v arch="_$(dpkg --print-architecture)." '$2 ~ /^debian-13-standard/ && index($2, arch) { print $2 }' | sort -V | tail -n 1)"
  [[ -n "$name" ]] || fail "Proxmox offers no Debian 13 template. Is this Proxmox VE 8.4 or newer?"
  if ! pveam list "$store" | awk '{ print $1 }' | grep -qxF "$store:vztmpl/$name"; then
    say "Downloading $name" >&2
    pveam download "$store" "$name" >&2
  fi
  printf '%s:vztmpl/%s' "$store" "$name"
}

create_container() {
  local template="$1" net="name=eth0,bridge=$bridge,ip=$ip"
  [[ -z "$gateway" ]] || net+=",gw=$gateway"
  say "Creating container $ctid ($hostname) on $storage"
  # nesting: the systemd of Debian 13 needs it, also in an unprivileged container
  pct create "$ctid" "$template" --hostname "$hostname" --ostype debian --unprivileged 1 --features nesting=1 \
    --cores "$cores" --memory "$memory" --swap 512 --rootfs "$storage:$disk" --net0 "$net" \
    --onboot 1 --timezone host --description "Risu recipe app. Update: update" >/dev/null
  pct start "$ctid" || fail "Container $ctid does not start. Remove it with: pct destroy $ctid"
}

wait_for_address() {
  local _
  for _ in {1..60}; do
    if pct exec "$ctid" -- hostname -I 2>/dev/null | grep -qE '[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+'; then
      return
    fi
    sleep 1
  done
  fail "Container $ctid got no address on $bridge. Look at it with: pct enter $ctid. Remove it with: pct destroy $ctid --force"
}

install_risu() {
  # Proxmox renews its template rarely, so a new container lacks months of Debian's security fixes
  local options=(--system)
  if [[ -n "$archive" ]]; then
    tar -xzOf "$archive" risu/install.sh >"$work/install.sh" || fail "$archive is not a Risu archive"
    pct push "$ctid" "$archive" /root/risu.tar.gz
    options+=(--archive /root/risu.tar.gz)
  else
    curl -fsSL --retry 3 -o "$work/install.sh" "$installer_url" || fail "Could not download $installer_url"
  fi
  [[ -z "$version" ]] || options+=(--version "$version")
  [[ -z "$public_url" ]] || options+=(--public-url "$public_url")

  pct push "$ctid" "$work/install.sh" /root/install-risu.sh --perms 0755
  pct exec "$ctid" -- /root/install-risu.sh "${options[@]}" ||
    fail "Risu was not installed. The container is still there: pct enter $ctid, or remove it with: pct destroy $ctid --force"
  pct exec "$ctid" -- rm -f /root/install-risu.sh /root/risu.tar.gz
}

# The name people know from other Proxmox scripts. Only here: on a machine with more than Risu it would be too general
add_update_command() {
  printf '#!/bin/sh\n# Updates Debian and Risu\nexec risu update --system "$@"\n' >"$work/update"
  pct push "$ctid" "$work/update" /usr/bin/update --perms 0755
}

main() {
  parse_options "$@"
  check_host
  [[ -n "$ctid" ]] || ctid="$(pvesh get /cluster/nextid)"
  [[ -n "$storage" ]] || storage="$(storage_for rootdir)"
  [[ -n "$storage" ]] || fail "No storage takes container disks. Allow it in Datacenter > Storage"
  work="$(mktemp -d)"
  trap 'rm -rf "$work"' EXIT

  local template
  template="$(debian_template)"
  create_container "$template"
  wait_for_address
  install_risu
  add_update_command
  say "Done. To update Debian and Risu later: pct exec $ctid -- update (or just update inside the container)"
}

main "$@"

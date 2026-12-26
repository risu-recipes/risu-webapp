#!/bin/sh
# Packs what an image runs (Bun, the API with its dependencies, the web app) into an archive for installs without
# Docker, so both ways run the same files. Only copies out of the image, so it also works for another architecture.
# Usage: build-archive.sh <image> <amd64|arm64> <version> <output folder>
set -eu

image="$1"
arch="$2"
version="$3"
out="$4"
[ -n "$version" ] || { echo "::error::build-archive.sh got no version"; exit 1; }

work="$(mktemp -d)"
container=""
trap '[ -z "$container" ] || docker rm -fv "$container" >/dev/null; rm -rf "$work"' EXIT
container="$(docker create --platform "linux/$arch" "$image")"

mkdir -p "$work/risu/bin" "$out"
docker cp -q "$container:/app/api" "$work/risu/api"
docker cp -q "$container:/app/web" "$work/risu/web"
docker cp -q -L "$container:/usr/local/bin/bun" "$work/risu/bin/bun"
cp packaging/bin/risu "$work/risu/bin/risu"
cp packaging/install.sh packaging/risu.service LICENSE "$work/risu/"
printf '%s\n' "$version" > "$work/risu/VERSION"

# Docker on a machine without support for the architecture may silently hand out its own
expected="$(case "$arch" in amd64) echo 3e00 ;; arm64) echo b700 ;; esac)"
if [ "$(od -An -tx1 -j18 -N2 "$work/risu/bin/bun" | tr -d ' ')" != "$expected" ]; then
  echo "::error::The image holds no $arch build"
  exit 1
fi

chmod -R u=rwX,go=rX "$work/risu"
chmod 0755 "$work/risu/bin/bun" "$work/risu/bin/risu" "$work/risu/install.sh"
tar -C "$work" --owner=0 --group=0 --numeric-owner --sort=name -czf "$out/risu-$version-linux-$arch.tar.gz" risu
ls -lh "$out/risu-$version-linux-$arch.tar.gz"

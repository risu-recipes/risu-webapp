#!/bin/sh
# Installs an archive in a fresh Debian with systemd, like the container on Proxmox, then updates it from a stand-in for
# GitHub. Checks that the server answers, that data and settings stay, and that a damaged download changes nothing.
# Usage: test-archive.sh <risu-<version>-linux-<arch>.tar.gz>
set -eu

archive="$(readlink -f "$1")"
name="risu-archive-test-$$"
image="$name:debian"

trap 'docker rm -fv "$name" >/dev/null 2>&1 || true; docker image rm -f "$image" >/dev/null 2>&1 || true' EXIT

docker build -q -t "$image" - >/dev/null <<'DOCKERFILE'
FROM debian:13-slim
RUN apt-get update -qq && apt-get install -y -qq systemd systemd-sysv >/dev/null
CMD ["/sbin/init"]
DOCKERFILE

docker run -d --name "$name" --privileged --cgroupns=private --tmpfs /run --tmpfs /tmp "$image" >/dev/null
docker cp -q "$archive" "$name:/root/$(basename "$archive")"
docker cp -q packaging/install.sh "$name:/root/install.sh"

# The PATH is the one `pct exec` on a Proxmox host gives
docker exec -i -e PATH=/sbin:/bin:/usr/sbin:/usr/bin "$name" bash -s -- "$(basename "$archive")" <<'TEST'
set -euo pipefail
file="$1"
check() { echo "== $*"; }
die() { echo "::error::$*"; journalctl -u risu -n 40 --no-pager || true; exit 1; }
for _ in {1..30}; do systemctl is-system-running 2>/dev/null | grep -qE 'running|degraded' && break; sleep 1; done

check "a fresh install"
/root/install.sh --archive "/root/$file" --public-url https://recipes.example.com
version="$(risu version)"
[[ "$file" == "risu-$version-linux-"* ]] || die "It says it is $version"
grep -q 'public_url: "https://recipes.example.com"' /var/lib/risu/config.yaml || die "The address is not in config.yaml"
[[ "$(stat -c %U "/proc/$(systemctl show risu -p MainPID --value)")" == risu ]] || die "It does not run as the user risu"
[[ "$(stat -c '%U %a' /var/lib/risu)" == "risu 700" ]] || die "Others can read the data folder"
systemctl is-enabled --quiet risu || die "It would not start with the system"
risu reset-admin

check "the web app and a picture library for this system"
exec 3<>/dev/tcp/127.0.0.1/3000
printf 'GET / HTTP/1.0\r\nHost: recipes.example.com\r\n\r\n' >&3
grep -q '<div id="root"' <&3 || die "The web app is not served"
(cd /opt/risu/api && /opt/risu/bin/bun -e 'const s = (await import("sharp")).default; await s({ create: { width: 9, height: 9, channels: 3, background: "red" } }).webp().toBuffer()') || die "sharp does not work"

# From here curl answers from a folder, as if it were GitHub
mkdir /root/release
printf '#!/bin/bash\nfor last; do :; done\nout=/dev/stdout\nwhile (($#)); do [[ $1 == -o ]] && out=$2; shift; done\n[[ $last == */releases\\?* ]] && last=releases.json\nexec cp "/root/release/${last##*/}" "$out"\n' >/usr/bin/curl
chmod +x /usr/bin/curl
mkdir -p /etc/ssl/certs && touch /etc/ssl/certs/ca-certificates.crt
printf '[{"tag_name": "v99.0.0-rc.1"}, {"tag_name": "v9.9.9"}, {"tag_name": "v9.10.0"}]' >/root/release/releases.json
arch="$(dpkg --print-architecture)"
new="risu-9.10.0-linux-$arch.tar.gz"
mkdir /root/new && tar -xzf "/root/$file" -C /root/new && echo 9.10.0 >/root/new/risu/VERSION
tar -czf "/root/release/$new" -C /root/new risu

check "a damaged download"
echo "0000000000000000000000000000000000000000000000000000000000000000  $new" >/root/release/SHA256SUMS
if risu update; then die "It was installed"; fi
[[ "$(risu version)" == "$version" ]] || die "It changed the installed version"
risu healthcheck || die "It stopped the server"

check "an update"
(cd /root/release && sha256sum "$new" >SHA256SUMS)
sed -i 's/timezone: .*/timezone: "Europe\/Berlin"/' /var/lib/risu/config.yaml
secret="$(sha256sum /var/lib/risu/secret)"
risu update
[[ "$(risu version)" == 9.10.0 ]] || die "Still $(risu version)"
grep -q Europe/Berlin /var/lib/risu/config.yaml || die "The settings were replaced"
[[ "$(sha256sum /var/lib/risu/secret)" == "$secret" ]] || die "The secret was replaced"
risu update | grep -q "already installed" || die "It would install the same version again"

check "no release"
cp /root/release/releases.json /root/releases.json
echo '[]' >/root/release/releases.json
if risu update >/root/none.log 2>&1; then die "It found a release"; fi
grep -q "There is no release yet" /root/none.log || die "It did not say that there is no release"

check "an update that does not start, and its repair"
broken="risu-9.11.0-linux-$arch.tar.gz"
echo '[{"tag_name": "v9.11.0"}]' >/root/release/releases.json
echo 9.11.0 >/root/new/risu/VERSION
cp /root/new/risu/api/src/index.ts /root/index.ts
echo 'process.exit(1)' >/root/new/risu/api/src/index.ts
tar -czf "/root/release/$broken" -C /root/new risu
(cd /root/release && sha256sum "$broken" >SHA256SUMS)
if risu update; then die "It called a server that does not start a success"; fi
[[ "$(cat /opt/risu.old/VERSION)" == 9.10.0 ]] || die "The version that worked is gone"
cp /root/index.ts /root/new/risu/api/src/index.ts
tar -czf "/root/release/$broken" -C /root/new risu
(cd /root/release && sha256sum "$broken" >SHA256SUMS)
risu update
risu healthcheck || die "The repaired version does not run"
[[ ! -e /opt/risu.old ]] || die "The old version was left behind"

check "an update with the packages of the system"
risu update --system | tee /root/system.log
grep -q "Updating the packages" /root/system.log || die "The packages were not updated"
grep -q "already installed" /root/system.log || die "It did not go on to Risu"
risu healthcheck || die "It stopped the server"
[[ "$(find /opt -maxdepth 1 -mindepth 1)" == /opt/risu ]] || die "Something was left in /opt: $(ls /opt)"
echo "The archive installs and updates"
TEST

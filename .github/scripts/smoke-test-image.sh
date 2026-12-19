#!/bin/sh
# Starts an image the way a fresh install does (an empty /data, only the public URL set) and waits until its health
# check passes, then runs reset-admin once, which needs the migrated database. Prints the container's log and fails
# when it does not get there, so an image that would crash-loop is never pushed.
# Usage: smoke-test-image.sh <image>
set -eu

image="$1"
name="risu-smoke-$$"

# Also removes the container's anonymous /data volume
trap 'docker rm -fv "$name" >/dev/null 2>&1 || true' EXIT

docker run -d --name "$name" -e RISU_SERVER_PUBLIC_URL=http://localhost:3000 "$image" >/dev/null

attempt=0
while [ "$attempt" -lt 60 ]; do
  attempt=$((attempt + 1))
  if docker exec "$name" bun /app/api/src/cli/healthcheck.ts >/dev/null 2>&1; then
    docker exec "$name" reset-admin
    echo "The image started and answers /api/v1/health"
    exit 0
  fi
  if [ "$(docker inspect -f '{{.State.Running}}' "$name")" != "true" ]; then
    break
  fi
  sleep 2
done

echo "::error::The image did not start or never answered its health check"
docker logs "$name" || true
exit 1

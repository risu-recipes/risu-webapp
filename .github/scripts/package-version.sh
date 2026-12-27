#!/bin/sh
# Prints the version in the root package.json. Without Node, so it works before setup-node
set -eu

version="$(sed -n 's/^  "version": "\([^"]*\)",\{0,1\}$/\1/p' package.json)"
if [ -z "$version" ]; then
  echo "::error::No version in package.json" >&2
  exit 1
fi
echo "$version"

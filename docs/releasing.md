# Releasing

The version is set in the root `package.json`. `apps/api` and `apps/web` carry the same number, and a test checks that.
The API reports it at `GET /api/v1/health` and on the admin overview. The image gets it from the `VERSION` build
argument (`RISU_VERSION`), which the release workflow sets from the tag.

## Steps

1. Set the new version in `package.json`, `apps/api/package.json` and `apps/web/package.json`.
2. In `CHANGELOG.md`, cut the `Unreleased` section to about one line per feature, since it becomes the release notes.
   Rename `## [Unreleased]` to `## [x.y.z] - YYYY-MM-DD`, add a fresh empty `## [Unreleased]` above it, and fix the
   compare links if you keep any.
3. Merge to `main` once CI is green.
4. Tag and push: `git tag vX.Y.Z && git push origin vX.Y.Z`.

The tag starts `.github/workflows/release.yml`:
- It first runs the whole CI workflow (checks, end-to-end tests, Docker build and start test) on the tagged commit. If
  any of it fails, nothing is built or published. Fix the problem, delete the tag and tag the fixed commit.
- It stops if the tag differs from the version in `package.json`.
- It builds the amd64 image with the version and starts it with an empty `/data` (`.github/scripts/smoke-test-image.sh`):
  the health check must pass and `reset-admin` must run, or nothing is pushed.
- It builds `linux/amd64` and `linux/arm64` and pushes `ghcr.io/risu-recipes/risu-webapp` with the tags `X.Y.Z`, `X.Y` and `X`,
  plus `latest` (the image name in lowercase, as registries need it). A 0.x version gets no `0` tag, since before
  1.0 a minor version may break things. A pre-release (`X.Y.Z-rc.1`) gets only its own tag, no `latest`. The image has
  an SBOM and, once the repository is public, a provenance attestation (GitHub offers it to private ones only on its
  Enterprise plan).
- It packs the pushed image into an archive per architecture for installs without Docker (`packaging/`,
  `.github/scripts/build-archive.sh`). It adds the archives and their checksums (`SHA256SUMS`) to the release after
  installing and updating one on a Debian system with systemd (`.github/scripts/test-archive.sh`).
- A 0.x version is marked as a pre-release (beta) on GitHub. `risu update` and the install scripts take betas, but no
  release candidates.
- It creates the GitHub release from the changelog section (or GitHub's generated notes if there is none).

The first time, set the package to public (repository > Packages > the image > Package settings) so people can pull it.

## Install scripts

`packaging/docker.sh` installs Risu with Docker. `https://risu-recipes.org/install.sh` redirects to it (`docker/Caddyfile`
in the website's repository). People run it from `main`, so a change affects everybody as soon as it is merged. Its path
and its options cannot change freely.

`packaging/proxmox.sh` creates a container and runs `packaging/install.sh` in it. People run both from `main`, so a change
affects everybody as soon as it is merged. An update (`risu update`) starts with the scripts of the installed version,
then `install.sh` of the new version takes over (`--unpacked`). That second part can change freely. The options and the
names of the release files cannot.

## Dry run

A manual run of the CI workflow (Actions > CI > Run workflow) builds both architectures without pushing. Do that as a dry
run before tagging.
Locally: `docker buildx build --platform linux/amd64,linux/arm64 .` (needs QEMU, `docker run --privileged --rm tonistiigi/binfmt --install all`).

## Pinned versions

Every GitHub Action is pinned by its full commit SHA, with the version in a comment (`@<sha> # v4.4.0`), and the base
images in the `Dockerfile` by digest (`node:24-slim@sha256:...`). A moved tag upstream therefore changes nothing here.
To update one, look up the new release's commit (`gh api repos/<owner>/<repo>/git/ref/tags/<tag>`, and for an
annotated tag follow it with `gh api repos/<owner>/<repo>/git/tags/<sha>`) or the new image digest
(`docker buildx imagetools inspect node:24-slim`), and change the SHA and the comment together. Images are not signed.

CI and local installs read the Bun version from `.bun-version`. Dependabot updates only the image in the `Dockerfile`,
so change `.bun-version` along with it. That way the tests run on the same Bun version the image ships.

## Architectures

- The web app is built once on the builder's own architecture (the output is plain files).
- The API stage runs on the target architecture, so `sharp` installs its prebuilt libvips binary for amd64 or arm64
  (musl is not used: `node:24-slim` and `oven/bun:slim` are both Debian/glibc, and both are multi-arch).
- arm64 runs under QEMU on the GitHub runners, which makes that part of the build slow (a few minutes); the layer
  cache (`type=gha`) helps on later runs. Before adding a native dependency, check that it has arm64 binaries.

#!/bin/sh
# Starts a built image the way Unraid does (as root, and with --user 99:100) and
# fails unless the server answers /api/health. Usage: scripts/docker-smoke.sh IMAGE [PLATFORM]
# PLATFORM (such as linux/arm64) runs an image built for another architecture under QEMU.
set -eu
image="$1"
platform="${2:-}"
# An emulated start is much slower, so it gets three minutes instead of one.
tries=30
[ -n "$platform" ] && tries=90
work="$(mktemp -d)"
trap 'docker rm -f gm-smoke >/dev/null 2>&1 || true; sudo rm -rf "$work" 2>/dev/null || rm -rf "$work"' EXIT

check() {
  name="$1"
  shift
  mkdir -p "$work/$name/data" "$work/$name/games"
  docker run -d --name gm-smoke -p 18080:8080 -v "$work/$name/data:/data" -v "$work/$name/games:/games" ${platform:+--platform "$platform"} "$@" "$image" >/dev/null
  for _ in $(seq 1 "$tries"); do
    if wget -qO- http://127.0.0.1:18080/api/health 2>/dev/null | grep -q '"ok"'; then
      echo "ok: $name"
      docker rm -f gm-smoke >/dev/null
      return 0
    fi
    sleep 2
  done
  echo "The image didn't start ($name):"
  docker logs gm-smoke || true
  exit 1
}

check root
# --user needs a data folder that user can write, as Unraid's appdata is.
mkdir -p "$work/user/data" "$work/user/games"
sudo chown -R 99:100 "$work/user" 2>/dev/null || chmod -R 777 "$work/user"
check user --user 99:100

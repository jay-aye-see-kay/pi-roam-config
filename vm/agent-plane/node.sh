#!/usr/bin/env bash
set -euo pipefail
version=26.15.1
case $(uname -m) in
  aarch64) arch=arm64; hash=47740c479c839dec174bfffccda8207540211c4d33031759fa168472f2fa6420 ;;
  x86_64) arch=x64; hash=382e7f8a496c242fcfa2063d23d7904cb5b0629a6cb059e26548f047511e41ae ;;
  *) exit 1 ;;
esac
prefix="$HOME/.local"
if [[ $("$prefix/bin/node" -v 2>/dev/null || :) != v$version ]]; then
  tmp=$(mktemp -d)
  trap 'rm -rf "$tmp"' EXIT
  curl -fsSL --retry 3 "https://nodejs.org/dist/v$version/node-v$version-linux-$arch.tar.xz" -o "$tmp/node.tar.xz"
  echo "$hash  $tmp/node.tar.xz" | sha256sum -c -
  mkdir -p "$prefix"
  tar -xJf "$tmp/node.tar.xz" --strip-components=1 -C "$prefix"
fi
export PATH="$prefix/bin:$PATH"
pi=1.12.0
if [[ ! -f $prefix/lib/node_modules/@earendil-works/pi-roam/package.json ]] || [[ $(node -p 'require(process.argv[1]).version' "$prefix/lib/node_modules/@earendil-works/pi-roam/package.json") != "$pi" ]]; then
  npm install --prefix "$prefix" -g --no-audit --no-fund "@earendil-works/pi-roam@$pi"
fi

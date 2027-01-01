#!/usr/bin/env bash
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
packages=(ca-certificates curl git openssh-client openssh-server xz-utils libatomic1 nftables jq ripgrep gh)
if ! dpkg-query -W -f='${db:Status-Abbrev}\n' "${packages[@]}" 2>/dev/null | awk '$1!="ii" {bad=1} END {exit bad}'; then
  apt-get update
  apt-get install -y --no-install-recommends "${packages[@]}"
fi

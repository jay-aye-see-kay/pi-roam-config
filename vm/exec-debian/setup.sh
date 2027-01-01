#!/usr/bin/env bash
# Development tools. Safe to run again, which is how an existing guest gets changes.
set -euo pipefail
user=$(id -un)
apt() { sudo DEBIAN_FRONTEND=noninteractive apt-get -o DPkg::Lock::Timeout=120 "$@"; }

sudo curl -fsSL https://mise.jdx.dev/gpg-key.pub -o /etc/apt/keyrings/mise.asc
echo "deb [signed-by=/etc/apt/keyrings/mise.asc] https://mise.jdx.dev/deb stable main" |
  sudo tee /etc/apt/sources.list.d/mise.list >/dev/null
apt update -q
apt install -y -q --no-install-recommends \
  build-essential cmake pkg-config python3-venv \
  docker.io docker-cli docker-buildx docker-compose \
  nix-setup-systemd mise \
  chromium chromium-sandbox fonts-liberation \
  fd-find file gh less rsync shellcheck sqlite3 tmux unzip zip

printf 'experimental-features = nix-command flakes\ntrusted-users = root %s\n' "$user" |
  sudo tee /etc/nix/nix.conf >/dev/null
sudo usermod --append --groups docker,nix-users "$user"
sudo systemctl restart nix-daemon
sudo systemctl enable --now docker

# Debian's Node is too old, so it comes from mise
mise use --global node@lts

# Commands over SSH get their PATH from PAM, login shells from /etc/profile
bins=$HOME/.local/bin:$HOME/.local/share/mise/shims:$HOME/.nix-profile/bin
echo "PATH=\"$bins:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin\"" | sudo tee /etc/environment >/dev/null
echo "export PATH=\"$bins:\$PATH\"" | sudo tee /etc/profile.d/zz-dev-tools.sh >/dev/null

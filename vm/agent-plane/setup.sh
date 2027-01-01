#!/usr/bin/env bash
# Safe to run again: an existing config checkout is the agent's, and is left alone.
set -euo pipefail
cd "$(dirname "$0")"
./node.sh

# Pushing needs `make github-login`
[[ -d ~/.config/pi/.git ]] || git clone https://github.com/jay-aye-see-kay/pi-roam-config.git ~/.config/pi

install -d -m700 ~/.config/systemd/user
install -Cm644 pi-roam.service ~/.config/systemd/user/pi-roam.service
if [[ -d /run/systemd/system ]]; then
  sudo loginctl enable-linger "$(id -un)"
  systemctl --user daemon-reload
  systemctl --user enable --now pi-roam
fi

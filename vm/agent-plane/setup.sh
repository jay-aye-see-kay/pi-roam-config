#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
./node.sh
install -d -m700 ~/.config/pi/server/default ~/.config/systemd/user
install -Cm600 ../../pi.json ~/.config/pi/server/default/pi.json
install -Cm644 pi-roam.service ~/.config/systemd/user/pi-roam.service
if [[ -d /run/systemd/system ]]; then
  sudo loginctl enable-linger "$(id -un)"
  systemctl --user daemon-reload
  systemctl --user enable --now pi-roam
fi

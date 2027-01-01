#!/usr/bin/env bash
# Puts the user's home on the guest's data disk, which outlives the guest.
set -euo pipefail
disk=$(echo /mnt/lima-*-data)
home=$LIMA_CIDATA_HOME
mountpoint -q "$disk" || { echo "no data disk at $disk" >&2; exit 1; }
if mountpoint -q "$home"; then exit 0; fi

# A new disk gets the home Lima made. One kept from an earlier guest keeps its
# files, but takes this guest's keys or Lima couldn't sign in.
mkdir -p "$disk/home"
cp -a --update=none "$home/." "$disk/home/"
cp -a "$home/.ssh/authorized_keys" "$disk/home/.ssh/authorized_keys"
chown "$LIMA_CIDATA_USER:" "$disk/home"
chmod 750 "$disk/home"

# Through fstab, so it's there before sign-ins and services on later boots.
# Lima's own mount of the disk comes too late for that.
echo "UUID=$(findmnt -n -o UUID "$disk") $home ext4 defaults,X-mount.subdir=home 0 2" >> /etc/fstab
systemctl daemon-reload
mount "$home"

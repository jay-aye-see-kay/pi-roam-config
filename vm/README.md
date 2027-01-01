# Local Lima setup

Lima YAML, guest scripts and Make. No host daemon. Both guests use Debian 13, `vz`, Lima's `user-v2` network and no host mounts. SSH agent forwarding is off.

| Guest | For | CPUs | Memory | System disk | Home disk |
|---|---|---|---|---|---|
| `agent-plane` | Pi Roam, its conversations and the config checkout | 4 | 8 GiB | 32 GiB | `agent-plane-data`, 50 GiB |
| `exec-debian` | code, builds, Docker, Nix, mise | 8 | 32 GiB | 100 GiB | `exec-debian-data`, 300 GiB |

Sized for an M1 Max with 64 GiB that does little else. Disks take up space only as they fill, and can grow but not shrink. The home disks outlive their guests; they are not a backup.

Run these commands from `vm/`.

## First run

1. `brew install lima`. Check that `limactl list` has no other `agent-plane` or `exec-debian` (`make up` reuses guests with those names) and that nothing listens on localhost port 8799.
2. `make up`.
3. `make github-login` and paste a [fine-grained token](https://github.com/settings/personal-access-tokens/new) for all repositories, with read and write access to Contents, Issues and Pull requests, and read access to Actions. Agents on both guests then act as you on GitHub. Run it again when the token expires.
4. `make login` and open the private owner link. It works once; don't share it. Set up model providers in the UI.
5. In global settings add a machine of type **SSH host**, host `exec-debian`, using this device's own SSH setup. Compare the key fingerprint with `limactl shell exec-debian -- ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub` before trusting it. Set session defaults to `exec-debian`.

## Changes

- `make configure` runs each guest's `setup.sh` again: tools on exec-debian; Node, Roam's version and its service on agent-plane. It never touches an existing config checkout. Restart after a change to the service or version: `limactl shell agent-plane -- systemctl --user restart pi-roam`.
- `lima/` is read when a guest is created. To apply changes there, rebuild: `limactl delete --force <guest>`, then `make up`. Home folders are kept; on exec-debian Docker's images and the Nix store are not.
- `make connect` sets up SSH from agent-plane to exec-debian, using public keys only. The private key stays on agent-plane.
- `make up`, `make down`, `make status`.

## Network

`lima/firewall.sh` keeps the guests off the Mac and its private networks, including Tailscale. The internet and the other guest stay reachable. Agents have sudo and could remove it, so it stops accidents only.

## Test without Lima

`make test` uses two disposable Debian 13 Docker containers, no bind mounts or published ports. It installs packages, repeats provisioning and SSH setup, clones the config from GitHub, starts Pi in the foreground as a non-root user, fetches the UI, checks config and runs a remote command. Does not cover systemd, the disks, the firewall, exec-debian's tools, the Pi UI or model calls.

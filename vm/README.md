# Local Lima setup

Lima YAML, guest scripts and Make. No host daemon. `agent-plane` runs Pi Roam as the ordinary guest user. `exec-debian` is plain Debian reachable with `ssh exec-debian` from agent-plane. Both use Debian 13, `vz`, Lima's `user-v2` network and no host mounts. SSH agent forwarding is off. This is resource separation, **not** a policy preventing Pi from working on agent-plane.

Run these commands from `vm/`.

## First run on Apple Silicon (not yet hardware tested)

1. Install Lima (`brew install lima`, targeting 2.3.2) and Make. Check `limactl list` first. Reserve the names `agent-plane` and `exec-debian` exclusively for this repo: **make up reuses and configures those names**, including SSH keys. Check that no global Lima overrides enable mounts. Review CPU, RAM and disk in `lima/` before creating machines; defaults total 10 GiB RAM and up to 112 GiB virtual disk. Reduce for smaller Macs. Keep physical disk headroom.
2. Free localhost port 8799 first. If already running Pi on your Mac, avoid a collision by choosing another unused port in `../pi.json` before setup and use that port in the browser. Do not stop your existing Pi from a session that depends on it.
3. Run `make up`. `make validate` checks the templates alone. Check `limactl shell agent-plane -- ssh exec-debian hostname` and `limactl shell agent-plane -- systemctl --user status pi-roam`. The first start downloads Node 26.15.1 (checksum verified) and Pi Roam 1.12.0. Lima should forward the guest loopback port to the Mac.
4. Run `limactl shell agent-plane -- bash -lc '$HOME/.local/bin/pi-roam login --link'` and open the private owner link locally. Don't share the link or service logs. Set up providers in the UI.
5. In global settings add a machine of type **SSH host**, host `exec-debian`, using this device's own SSH setup. Use the guest username from `limactl shell exec-debian -- id -un` if prompted. Test and compare the key fingerprint with `limactl shell exec-debian -- ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub` before trusting. Set session defaults to `exec-debian`, then verify with `hostname` in a fresh session. The registration and default are manual, not written into Pi's internal database.

## Changes

- `make status`, `make down`, `make up`. Existing guests retain their disks. Lima embeds provisioning scripts at creation; editing the YAML or `lima/packages.sh` does not reconcile existing instances. `limactl edit` is available for supported changes.
- `make connect` provisions SSH using public keys only. The private key stays on agent-plane. Reconnecting refreshes the trusted host key via Lima. After rebuilding agent-plane, remove its obsolete public key from exec-debian if retaining that guest.
- `make configure` copies the tracked agent-plane scripts, service and **replaces** the guest's default pi.json. Edit `../pi.json` here, not the installed copy. Restart after changes: `limactl shell agent-plane -- systemctl --user restart pi-roam`. No automatic Git pulls. Keep credentials and conversation data out of this repo.
- AgentsView is deferred until a release with the Pi Roam provider. Run it as the same user on agent-plane; Pi stores sessions under `~/.local/share/pi/pis/default/workers/`. No exporter needed.

## Test without Lima

`make test` uses two disposable Debian 13 Docker containers, no bind mounts or published ports. It installs packages, repeats provisioning and SSH setup, checks key deduplication, starts Pi in the foreground as a non-root user, fetches the UI, checks config and runs a remote command. It removes the containers and network on exit. Requires internet access. Does not simulate launch at boot, systemd, Lima DNS/forwarding, the Pi UI trust step or model calls.

# pi-roam-config

My personal Pi Roam configuration. [pi.json](pi.json) is the config for the default Pi server. On Linux it goes in `~/.config/pi/server/default/`. Keep credentials, SSH keys and conversation databases outside the repo.

## Optional local VMs

All VM setup lives in [vm/](vm/README.md). On Apple Silicon I use two Debian 13 guests:

- **agent-plane** runs Pi Roam and stores conversations.
- **exec-debian** runs development tools and builds. Pi reaches it via `ssh exec-debian`.

The guests don't mount Mac files. This separates workloads; it doesn't prevent an agent from working on `agent-plane`.

Read the [first-run notes](vm/README.md) before running `make -C vm up`, especially if Pi is already listening on port 8799. The Docker smoke test is `make -C vm test`.

[MIT](LICENSE)

# pi-roam-config

My personal Pi Roam configuration. This repo is the `~/.config/pi` folder of the machine Pi Roam runs on, as a git checkout: Roam reads it and never writes to it, and its agents edit it, commit and push to `main`. [AGENTS.md](AGENTS.md) tells them how.

- [server/default/pi.json](server/default/pi.json): the default Pi server's config.
- `plugins/`, `skills/`, `prompts/`: picked up by Roam once they exist.
- [vm/](vm/README.md): the VMs it all runs in.

Keep credentials, SSH keys and conversation databases outside the repo.

## VMs

On Apple Silicon I use two Debian 13 guests:

- **agent-plane** runs Pi Roam and stores conversations.
- **exec-debian** runs development tools and builds. Pi reaches it via `ssh exec-debian`.

The guests don't mount Mac files. Agents have sudo in both: the VM is the boundary. Read changes to `vm/` before running them on the Mac, since agents can push here.

Read the [first-run notes](vm/README.md) before running `make -C vm up`. The Docker smoke test is `make -C vm test`.

[MIT](LICENSE)

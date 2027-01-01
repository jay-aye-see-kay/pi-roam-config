# This Pi

Pi Roam runs on the VM `agent-plane` ("This device"). Project work, builds and Docker belong on `exec-debian`.

## Changing your own setup

Your config is the git checkout at `~/.config/pi` on agent-plane, pushed to the **public** repo
https://github.com/jay-aye-see-kay/pi-roam-config. To change it, work on This device:

1. `git -C ~/.config/pi pull --rebase` first.
2. Edit. Roam reads:
   - `AGENTS.md`: this file, given to every session.
   - `server/default/pi.json`: the server's config. Check it with `pi-roam config check`.
   - `plugins/<name>/`: plugins. Load changes with the plugins `apply` tool, and restart with its `restart` tool,
     never with `pi-roam restart` from your own shell.
   - `skills/` and `prompts/`: only for sessions working on This device.
3. Once it works, commit and push to `main`.

Settings changed in Roam's UI are stored in its database, not here. Prefer a file when there is a choice.

Never commit credentials, keys, sign-in links or conversation contents.

`vm/` builds these VMs and is run from the Mac, by a person who reads the diff first. Edits there do nothing until
then. Home folders survive a rebuild of the VMs, the rest of the system doesn't: add packages worth keeping to
`vm/exec-debian/setup.sh`.

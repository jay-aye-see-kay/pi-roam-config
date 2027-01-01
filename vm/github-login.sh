#!/usr/bin/env bash
# Run from the Mac. Signs gh and git in to GitHub on both guests with one token.
# It goes over stdin, so it never shows in a process list or shell history.
set -euo pipefail
read -rsp 'GitHub token: ' token
echo
[[ -n $token ]]
for vm in agent-plane exec-debian; do
  echo "== $vm"
  printf '%s\n' "$token" | limactl shell --workdir / "$vm" -- gh auth login --hostname github.com --git-protocol https --with-token
  limactl shell --workdir / "$vm" -- bash -se <<'SH'
gh auth setup-git
git config --global user.name 'Jack Rose'
git config --global user.email '23488939+jay-aye-see-kay@users.noreply.github.com'
gh api user --jq '"Signed in as " + .login'
SH
done

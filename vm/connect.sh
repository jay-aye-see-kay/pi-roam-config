#!/usr/bin/env bash
# Run from the Mac. Only public keys cross the host.
set -euo pipefail
if [[ ${DOCKER_TEST:-0} == 1 ]]; then
  guest() { local name=$1; shift; docker exec -i -u agent -w /home/agent "$TEST_PREFIX-$name" "$@"; }
else
  guest() { local name=$1; shift; limactl shell --workdir / "$name" -- "$@"; }
fi
remote=$(guest exec-debian id -un)
hostkey=$(guest exec-debian cat /etc/ssh/ssh_host_ed25519_key.pub)
key=$(guest agent-plane bash -se <<'SH'
cd "$HOME"
install -d -m700 .ssh
if [[ ! -f .ssh/exec-debian ]]; then
  ssh-keygen -q -t ed25519 -N '' -f .ssh/exec-debian -C agent-plane-to-exec-debian
fi
cat .ssh/exec-debian.pub
SH
)
[[ $remote =~ ^[a-zA-Z0-9_.-]+$ && $key == ssh-ed25519\ * && $hostkey == ssh-ed25519\ * ]]
guest exec-debian bash -se -- "$key" <<'SH'
cd "$HOME"
install -d -m700 .ssh
touch .ssh/authorized_keys
chmod 600 .ssh/authorized_keys
grep -Fqx -- "$1" .ssh/authorized_keys || printf '%s\n' "$1" >> .ssh/authorized_keys
SH
guest agent-plane bash -se -- "$remote" "$hostkey" <<'SH'
cd "$HOME"
umask 077
printf 'lima-exec-debian.internal %s\n' "$2" > .ssh/exec-debian_hosts
cat > .ssh/exec-debian.conf <<CFG
Host exec-debian
    HostName lima-exec-debian.internal
    User $1
    IdentityFile ~/.ssh/exec-debian
    IdentitiesOnly yes
    UserKnownHostsFile ~/.ssh/exec-debian_hosts
    StrictHostKeyChecking yes
    ForwardAgent no
Host *
CFG
touch .ssh/config
if ! grep -Fxq 'Include ~/.ssh/exec-debian.conf' .ssh/config; then
  sed -i '1iInclude ~/.ssh/exec-debian.conf' .ssh/config
  [[ -s .ssh/config ]] || echo 'Include ~/.ssh/exec-debian.conf' > .ssh/config
fi
ssh -o BatchMode=yes -o ConnectTimeout=10 exec-debian 'echo Connected to $(hostname) as $(id -un)'
SH

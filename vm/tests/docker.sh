#!/usr/bin/env bash
# No host mounts or published ports. Create an unprivileged guest user.
set -euo pipefail
cd "$(dirname "$0")/.."
export TEST_PREFIX=agents-$$ DOCKER_TEST=1
c=$TEST_PREFIX-agent-plane
e=$TEST_PREFIX-exec-debian
docker network create "$TEST_PREFIX" >/dev/null
cleanup() {
  docker rm -f "$c" "$e" >/dev/null 2>&1 || :
  docker network rm "$TEST_PREFIX" >/dev/null
}
trap cleanup EXIT
for role in exec-debian agent-plane; do
  name=$TEST_PREFIX-$role
  docker run -d --name "$name" --network "$TEST_PREFIX" --network-alias "lima-$role.internal" debian:13-slim sleep infinity
  docker exec "$name" useradd -m -s /bin/bash agent
  docker cp lima/packages.sh "$name:/tmp/"
  docker exec "$name" bash /tmp/packages.sh
  docker exec "$name" bash /tmp/packages.sh
done
docker exec "$e" bash -c 'mkdir -p /run/sshd && /usr/sbin/sshd'
./connect.sh
./connect.sh
test "$(docker exec "$e" grep -c agent-plane-to-exec-debian /home/agent/.ssh/authorized_keys)" = 1
docker exec "$c" mkdir -p /opt/vm
docker cp agent-plane "$c:/opt/vm/"
docker cp ../pi.json "$c:/opt/"
run() { docker exec -u agent -w /home/agent "$c" env PATH=/home/agent/.local/bin:/usr/bin:/bin "$@"; }
run /opt/vm/agent-plane/setup.sh
docker exec -du agent "$c" bash -c 'export PATH=$HOME/.local/bin:$PATH; pi-roam server >/tmp/pi.log 2>&1'
run curl -fsS --retry 15 --retry-connrefused --retry-delay 1 http://127.0.0.1:8799/ -o /tmp/home
run test -s /tmp/home
run /opt/vm/agent-plane/setup.sh
run pi-roam status
run pi-roam config check >/dev/null
run ssh -o BatchMode=yes exec-debian 'test "$(id -un)" = agent'
echo 'Docker smoke test passed'

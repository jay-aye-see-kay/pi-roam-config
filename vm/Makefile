.PHONY: up down validate configure connect status test

up: validate
	@set -eu; names=$$(limactl list --format '{{.Name}}'); \
	for vm in exec-debian agent-plane; do \
	  if ! echo "$$names" | grep -qx "$$vm"; then \
	    limactl create -y --name="$$vm" "lima/$$vm.yaml"; \
	  fi; \
	  limactl start "$$vm"; \
	done
	$(MAKE) connect configure

validate:
	limactl validate lima/agent-plane.yaml
	limactl validate lima/exec-debian.yaml

connect:
	./connect.sh

configure:
	COPYFILE_DISABLE=1 tar -C .. -cf - vm/agent-plane/node.sh vm/agent-plane/setup.sh vm/agent-plane/pi-roam.service pi.json | limactl shell --workdir / agent-plane -- bash -ec 'cd "$$HOME"; mkdir -p .pi-roam-config; tar -xf - -C .pi-roam-config; bash .pi-roam-config/vm/agent-plane/setup.sh'

down:
	limactl stop agent-plane
	limactl stop exec-debian

status:
	limactl list

test:
	./tests/docker.sh

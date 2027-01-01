.PHONY: up disks down validate connect configure configure-agent-plane configure-exec-debian github-login login status test

up: validate disks
	@set -eu; names=$$(limactl list --format '{{.Name}}'); \
	for vm in exec-debian agent-plane; do \
	  if ! echo "$$names" | grep -qx "$$vm"; then \
	    limactl create -y --name="$$vm" "lima/$$vm.yaml"; \
	  fi; \
	  limactl start "$$vm"; \
	done
	$(MAKE) connect
	$(MAKE) -j2 configure

# The home folders. Deleting a guest leaves them.
disks:
	limactl disk list --json | grep -q '"agent-plane-data"' || limactl disk create agent-plane-data --size 50GiB --format raw
	limactl disk list --json | grep -q '"exec-debian-data"' || limactl disk create exec-debian-data --size 300GiB --format raw

validate:
	limactl validate lima/agent-plane.yaml
	limactl validate lima/exec-debian.yaml

connect:
	./connect.sh

configure: configure-agent-plane configure-exec-debian

# Send the guest's folder over and run its setup.sh
configure-agent-plane configure-exec-debian: configure-%:
	COPYFILE_DISABLE=1 tar --no-xattrs -cf - $* | limactl shell --workdir / $* -- \
	  bash -ec 'mkdir -p ~/.cache/vm-setup; tar -xf - -C ~/.cache/vm-setup; bash ~/.cache/vm-setup/$*/setup.sh'

# Asks for a token and signs both guests in to GitHub with it
github-login:
	@./github-login.sh

# Prints a private, one-time owner link
login:
	@limactl shell --workdir / agent-plane -- bash -c 'PATH=~/.local/bin:$$PATH pi-roam login --link'

down:
	limactl stop agent-plane
	limactl stop exec-debian

status:
	limactl list

test:
	./tests/docker.sh

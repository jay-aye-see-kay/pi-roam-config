#!/usr/bin/env bash
# Keeps the guests off the Mac and the networks it is on. Lima's gateway is the
# Mac itself, so services listening only on its localhost would answer them.
# This stops accidents, not an agent that uses sudo to remove it.
set -euo pipefail
cat > /etc/nftables.conf <<'CONF'
#!/usr/sbin/nft -f
# Only our own table: flushing everything would take Docker's rules too
table inet mac_guard
delete table inet mac_guard
table inet mac_guard {
  chain guard {
    oifname != "eth0" accept
    ct state established,related accept
    # DNS and DHCP come from the gateway
    ip daddr 192.168.104.2 udp dport { 53, 67 } accept
    ip daddr 192.168.104.2 tcp dport 53 accept
    ip daddr 192.168.104.2 reject
    # The other guest
    ip daddr 192.168.104.0/24 accept
    ip daddr { 10.0.0.0/8, 100.64.0.0/10, 169.254.0.0/16, 172.16.0.0/12, 192.168.0.0/16 } reject
    ip6 daddr fc00::/7 reject
  }
  chain output {
    type filter hook output priority 0; policy accept;
    jump guard
  }
  # Docker's containers
  chain forward {
    type filter hook forward priority 0; policy accept;
    jump guard
  }
}
CONF
nft -f /etc/nftables.conf
systemctl enable -q nftables.service

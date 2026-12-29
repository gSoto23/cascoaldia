#!/usr/bin/env bash
# Once, as root, on a new Ubuntu server. Running it again changes nothing that is there.
set -euo pipefail

apt-get update -q
apt-get install -yq docker.io docker-compose-v2 unattended-upgrades
install -d -m 700 /opt/radarepp /opt/radarepp/releases
# Who signs the certificates of the databases of AWS.
curl -fsSo /opt/radarepp/database.pem https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem
chmod 644 /opt/radarepp/database.pem

# With 2 GB, one bad moment must not stop everything.
if [[ ! -f /swapfile ]]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >>/etc/fstab
fi

# timer <name> <when>: runs that script of the current version.
timer() {
  printf '[Service]\nType=oneshot\nExecStart=/opt/radarepp/current/%s.sh\n' "$1" \
    >"/etc/systemd/system/radarepp-$1.service"
  printf '[Timer]\nOnCalendar=%s\nPersistent=true\n[Install]\nWantedBy=timers.target\n' "$2" \
    >"/etc/systemd/system/radarepp-$1.timer"
}
timer backup '*-*-* 08:00:00 UTC' # 2 a. m. in Costa Rica
timer watch '*:0/15'
systemctl daemon-reload
systemctl enable --now radarepp-backup.timer radarepp-watch.timer

set -euo pipefail
fetch() {
    local path=$1 digest=$2 file
    file=$(basename "$path")
    curl --silent --show-error --fail --retry 2 "https://raw.githubusercontent.com/$GITHUB_REPOSITORY/$revision/$path" -o "$file"
    echo "$digest  $file" | sha256sum --check -
}

    revision=92f44dcea7ff19e9123a30c63c167a2938df5a55
    fetch packages/emails/email-manager.ts 41cc872a18fc7c4649602f48af57cd31883d10bedc563ed3395fd762dd68159f
    fetch packages/trpc/server/routers/viewer/bookings/addGuests.handler.ts 00f31f61d2a11ba8550312b2941824c1c53d488d220b0c32f19a801fd3c301ca
    fetch yarn.lock 1a24d76a09c69e30b49b94dc90e90a021afae93c2fb4d678f18a7ccef24e0e22
    echo '{"name":"mail-fixture","private":true,"packageManager":"yarn@3.4.1","dependencies":{"nodemailer":"^6.7.8"}}' > package.json
    python3 - <<'PY'
from pathlib import Path
lock = Path("yarn.lock")
text = lock.read_text()
header = text.split("\n\n", 2)[:2]
package = next(part for part in text.split("\n\n") if part.startswith('"nodemailer@npm:^6.7.8":'))
workspace = '''"mail-fixture@workspace:.":
  version: 0.0.0-use.local
  resolution: "mail-fixture@workspace:."
  dependencies:
    nodemailer: ^6.7.8
  languageName: unknown
  linkType: soft'''
lock.write_text("\n\n".join([*header,workspace,package])+"\n")
PY
    YARN_NODE_LINKER=node-modules YARN_ENABLE_SCRIPTS=false corepack yarn install --immutable

sudo ip netns add fixtures
sudo ip link add app0 type veth peer name mail0 netns fixtures
sudo ip addr add 192.0.2.1/29 dev app0
sudo ip link set app0 up
sudo ip -n fixtures link set mail0 up
for address in 2 3 4; do
    sudo ip -n fixtures addr add "192.0.2.$address/29" dev mail0
done
sudo ip netns exec fixtures sudo -u "$(id -un)" python3 services.py "$1" >service.log 2>&1 &
for i in {1..50}; do
    if [[ -f ready ]]; then exit 0; fi
    sleep 0.1
done
cat service.log
exit 1

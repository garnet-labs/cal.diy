set -euo pipefail
test -f ready
: > observations.jsonl
timeout 40s env -i PATH="$PATH" HOME="$PWD" node --experimental-strip-types guests.mjs
echo 'Operation completed'

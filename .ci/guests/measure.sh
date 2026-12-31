set -euo pipefail
test -f ready
mode=$(cat mode)
variants=("$mode")
if [[ "${PREFLIGHT:-0}" == 1 ]]; then
    variants=(original "$mode")
fi
flags=()
if [[ "$1" == storage ]]; then
    flags+=("NODE_EXTRA_CA_CERTS=$PWD/local.crt")
fi
for variant in "${variants[@]}"; do
    if [[ "${PREFLIGHT:-0}" == 1 ]]; then echo "Running $variant"; fi
    : > observations.jsonl
    timeout 40s env -i PATH="$PATH" HOME="$PWD" PREFLIGHT="${PREFLIGHT:-0}" "${flags[@]}" node --experimental-strip-types "$1.mjs" "$variant"
    echo 'Operation completed'
done

#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
major="${1:?Usage: test-release.sh 46|47|48|49|50|51}"
uuid=topbar-all-monitors@fa8i.github.io
blur=artifacts/test-deps/blur-my-shell-80
if [[ ! -d "$blur" ]]; then
    echo "Run python3 scripts/fetch-blur-test-dependency.py first" >&2
    exit 1
fi

case "$major" in
    46|47|48|49) run=(./scripts/test-gnome-compat.sh "$major") ;;
    50) run=(python3 scripts/test-gnome50.py) ;;
    51) run=(./scripts/test-gnome51.sh) ;;
    *) echo "Unsupported Shell version: $major" >&2; exit 1 ;;
esac
if [[ "$major" == 50 ]]; then
    blur="$PWD/$blur"
else
    blur="/src/$blur"
fi

unset TOPBAR_TEST_METADATA_ONLY TOPBAR_TEST_BLUR_DIR TOPBAR_TEST_BLUR
export TOPBAR_STRESS_CYCLES="${TOPBAR_STRESS_CYCLES:-8}"
export TOPBAR_THREE_MONITORS=0 TOPBAR_BLUR_ORDER=before
export TOPBAR_ZIP="$uuid-gnome$major.zip"
"${run[@]}"
export TOPBAR_TEST_BLUR_DIR="$blur"
"${run[@]}"
export TOPBAR_THREE_MONITORS=1 TOPBAR_BLUR_ORDER=after
export TOPBAR_ZIP="$uuid.zip"
"${run[@]}"

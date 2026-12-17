#!/usr/bin/env bash
set -euo pipefail

major="${1:?Usage: test-gnome-compat.sh 46|47|48|49}"
case "$major" in
    46) fedora=40 ;;
    47) fedora=41 ;;
    48) fedora=42 ;;
    49) fedora=43 ;;
    *) echo 'Supported test targets: 46, 47, 48, 49' >&2; exit 1 ;;
esac
project_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
image="${TOPBAR_COMPAT_IMAGE:-topbar-gnome-compat:$major}"
results_dir="$(mktemp -d "${TMPDIR:-/tmp}/topbar-gnome${major}.XXXXXX")"
container=""
cleanup() {
    if [[ -n "$container" ]]; then
        docker cp "$container:/results/." "$results_dir/" >/dev/null 2>&1 || true
        docker rm -f "$container" >/dev/null
    fi
    echo "GNOME $major test artifacts: $results_dir"
}
trap cleanup EXIT
if [[ -z "${TOPBAR_COMPAT_IMAGE:-}" ]]; then
    docker build --build-arg "FEDORA_VERSION=$fedora" -t "$image" \
        -f "$project_dir/tests/gnome-compat/Dockerfile" "$project_dir/tests/gnome-compat"
fi
docker image inspect --format '{{.Id}}' "$image" > "$results_dir/image-id.txt"
container="$(docker create --network none --shm-size 512m \
    -e "TOPBAR_SHELL_MAJOR=$major" \
    -e "TOPBAR_TEST_METADATA_ONLY=${TOPBAR_TEST_METADATA_ONLY:-0}" \
    -e "TOPBAR_ZIP=${TOPBAR_ZIP:-}" \
    -e "TOPBAR_TEST_BLUR_DIR=${TOPBAR_TEST_BLUR_DIR:-}" \
    -e "TOPBAR_BLUR_ORDER=${TOPBAR_BLUR_ORDER:-before}" \
    -e "TOPBAR_STRESS_CYCLES=${TOPBAR_STRESS_CYCLES:-3}" \
    -e "TOPBAR_THREE_MONITORS=${TOPBAR_THREE_MONITORS:-0}" \
    --mount "type=bind,source=$project_dir,target=/src,readonly" "$image")"
docker start -a "$container" || true
exit "$(docker inspect --format '{{.State.ExitCode}}' "$container")"

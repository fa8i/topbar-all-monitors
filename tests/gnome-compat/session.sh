#!/usr/bin/env bash
set -euo pipefail

shell_version="$(gnome-shell --version | awk '{print $3}')"
mutter_version="$(rpm -q --qf '%{VERSION}' mutter)"
if [[ "${shell_version%%.*}" != "$TOPBAR_SHELL_MAJOR" ]] ||
   [[ "${mutter_version%%.*}" != "$TOPBAR_SHELL_MAJOR" ]]; then
    echo "Expected Shell/Mutter $TOPBAR_SHELL_MAJOR; found $shell_version / $mutter_version" >&2
    exit 1
fi
export TOPBAR_SHELL_VERSION="$shell_version"

mkdir -p "$HOME/.local/share/gnome-shell/extensions" "$XDG_RUNTIME_DIR" /results
chmod 700 "$XDG_RUNTIME_DIR"
if [[ -n "${TOPBAR_ZIP:-}" ]]; then
    gnome-extensions install "/src/dist/$TOPBAR_ZIP"
else
    cp -a /src/topbar-all-monitors@fa8i.github.io "$HOME/.local/share/gnome-shell/extensions/"
fi

# Used only to reproduce the old metadata-only workaround in the baseline.
if [[ "${TOPBAR_TEST_METADATA_ONLY:-0}" == 1 ]]; then
    python3 - <<'PY'
import json, os
from pathlib import Path
p = Path(os.environ['HOME']) / '.local/share/gnome-shell/extensions/topbar-all-monitors@fa8i.github.io/metadata.json'
m = json.loads(p.read_text())
m['shell-version'] = [os.environ['TOPBAR_SHELL_MAJOR']]
p.write_text(json.dumps(m))
PY
fi

fixture="$HOME/.local/share/gnome-shell/extensions/topbar-test@local"
mkdir -p "$fixture"
printf '{"uuid":"topbar-test@local","name":"Isolated test driver","description":"Container test fixture","shell-version":["%s"]}' "$TOPBAR_SHELL_MAJOR" > "$fixture/metadata.json"
cat > "$fixture/extension.js" <<'EOF'
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
export default class TestDriver extends Extension {
    enable() { global.context.unsafe_mode = true; }
    disable() { global.context.unsafe_mode = false; }
}
EOF

mkdir -p /run/dbus
rm -f /run/dbus/pid /run/dbus/system_bus_socket
dbus-daemon --system --fork
rmdir /run/systemd/seats 2>/dev/null || true

dbus-run-session -- bash -eu -c '
    gsettings set org.gnome.shell disable-extension-version-validation false
    gsettings set org.gnome.shell enabled-extensions '\''["topbar-all-monitors@fa8i.github.io", "topbar-test@local"]'\''
    source /src/tests/gnome-compat/setup-blur.sh
    gsettings set org.gnome.mutter experimental-features '\''["scale-monitor-framebuffer"]'\''
    gnome-shell --headless --wayland --no-x11 \
        "${virtual_monitors[@]}" \
        > /results/shell.log 2>&1 &
    shell_pid=$!
    trap '\''kill "$shell_pid" 2>/dev/null || true'\'' EXIT
    python3 /src/tests/gnome51/check.py
' 2>/results/session.log

# Sourced only by disposable compositor test sessions.
gsettings set org.gnome.desktop.input-sources sources "[('xkb', 'us')]"
if [[ -n "${TOPBAR_TEST_BLUR_DIR:-}" ]]; then
    cp -a "$TOPBAR_TEST_BLUR_DIR" "$HOME/.local/share/gnome-shell/extensions/blur-my-shell@aunetx"
    glib-compile-schemas "$HOME/.local/share/gnome-shell/extensions/blur-my-shell@aunetx/schemas"
    gsettings --schemadir "$HOME/.local/share/gnome-shell/extensions/blur-my-shell@aunetx/schemas" \
        set org.gnome.shell.extensions.blur-my-shell power-saver false
    export TOPBAR_TEST_BLUR=1
fi

if [[ "${TOPBAR_TEST_BLUR:-0}" == 1 ]]; then
    setup_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
    python3 "$setup_dir/wallpaper.py" "$HOME/topbar-test-wallpaper.png"
    gsettings set org.gnome.desktop.background picture-uri "file://$HOME/topbar-test-wallpaper.png"
    gsettings set org.gnome.desktop.background picture-uri-dark "file://$HOME/topbar-test-wallpaper.png"
    if [[ "${TOPBAR_BLUR_ORDER:-before}" == before ]]; then
        gsettings set org.gnome.shell enabled-extensions '["topbar-test@local", "blur-my-shell@aunetx", "topbar-all-monitors@fa8i.github.io"]'
    else
        gsettings set org.gnome.shell enabled-extensions '["topbar-test@local", "topbar-all-monitors@fa8i.github.io", "blur-my-shell@aunetx"]'
    fi
fi

virtual_monitors=(--virtual-monitor 1920x1080 --virtual-monitor 2560x1440)
if [[ "${TOPBAR_THREE_MONITORS:-0}" == 1 ]]; then
    virtual_monitors+=(--virtual-monitor 1600x900)
fi

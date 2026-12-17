ARG FEDORA_VERSION=42
FROM fedora:${FEDORA_VERSION}

RUN dnf -y --setopt=install_weak_deps=False install \
        gnome-shell mutter dbus-daemon mesa-dri-drivers \
        python3-gobject gtk4 procps-ng \
    && dnf clean all

ENV HOME=/tmp/topbar-home \
    XDG_RUNTIME_DIR=/tmp/topbar-runtime \
    XDG_CURRENT_DESKTOP=GNOME \
    LIBGL_ALWAYS_SOFTWARE=1

ENTRYPOINT ["bash", "/src/tests/gnome-compat/session.sh"]

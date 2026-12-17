# Top Bar All Monitors

Use Activities, the calendar and Quick Settings on any monitor. The menu
opens on the screen you clicked. Drag an empty part of the bar to move a
maximized window. Fullscreen hides the bar only on that screen.

## Installation

For GNOME 50, install the stable version from
[GNOME Extensions](https://extensions.gnome.org/extension/10094/top-bar-all-monitors/)
or [download v0.2.5](https://github.com/fa8i/topbar-all-monitors/releases/download/v0.2.5/topbar-all-monitors%40fa8i.github.io.zip).
See [older releases](docs/releases.md#published-downloads) for previous downloads.

## GNOME 46 to 51

This branch supports GNOME Shell 46 to 51 on Wayland. The new packages are
available to build locally. Use the combined ZIP if you plan to upgrade GNOME.

| GNOME Shell | Tested with Mutter | Local package |
| --- | --- | --- |
| 46.10 | 46.9 | `topbar-all-monitors@fa8i.github.io-gnome46.zip` |
| 47.10 | 47.10 | `topbar-all-monitors@fa8i.github.io-gnome47.zip` |
| 48.8 | 48.8 | `topbar-all-monitors@fa8i.github.io-gnome48.zip` |
| 49.10 | 49.8 | `topbar-all-monitors@fa8i.github.io-gnome49.zip` |
| 50.1 | 50.1 | `topbar-all-monitors@fa8i.github.io-gnome50.zip` |
| 51.1 | 51.1 | `topbar-all-monitors@fa8i.github.io-gnome51.zip` |

The [GitHub releases](https://github.com/fa8i/topbar-all-monitors/releases)
page lists installable packages under Assets. The automatic source archives
contain the whole repository.

## Build and install locally

Run `gnome-shell --version` to identify your Shell version. From the repository
root, build the packages with Python 3 and check their hashes.

```sh
./scripts/package.sh
(cd dist && sha256sum --check SHA256SUMS)
```

Choose one ZIP. For example, on GNOME 46 run

```sh
gnome-extensions install dist/topbar-all-monitors@fa8i.github.io-gnome46.zip
```

Log out and back in, then run

```sh
gnome-extensions enable topbar-all-monitors@fa8i.github.io
```

The combined package is `dist/topbar-all-monitors@fa8i.github.io.zip`.
All variants share a UUID. Install only one.

## Scope and testing

The layout follows the stock GNOME controls. Third-party indicators, custom
panel layouts and per-monitor preferences are outside its scope. The native
menu is shared, so only one copy can be open at a time.

See [testing and maintenance](docs/testing.md) for the virtual display tests,
Blur My Shell setup and known limitations. See [releases](docs/releases.md)
for the branch policy and review process.

## Support

[Buy Me a Coffee](https://buymeacoffee.com/fa8i)

## License

GPL-3.0-or-later.

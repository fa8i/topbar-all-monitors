# Top Bar All Monitors

Use Activities, the calendar and Quick Settings on any monitor. The menu
opens on the screen you clicked. Drag an empty part of the bar to move a
maximized window. Fullscreen hides the bar only on that screen.

## Downloads

[Download v0.3.0 for GNOME Shell 46 through 51](https://github.com/fa8i/topbar-all-monitors/releases/download/v0.3.0/topbar-all-monitors%40fa8i.github.io.zip) on Wayland.
This ZIP works across Shell upgrades. For a single Shell version, choose the
matching download below. Install only one package.

| GNOME Shell | Tested with Mutter | Download |
| --- | --- | --- |
| 46.10 | 46.9 | [GNOME 46 ZIP](https://github.com/fa8i/topbar-all-monitors/releases/download/v0.3.0/topbar-all-monitors%40fa8i.github.io-gnome46.zip) |
| 47.10 | 47.10 | [GNOME 47 ZIP](https://github.com/fa8i/topbar-all-monitors/releases/download/v0.3.0/topbar-all-monitors%40fa8i.github.io-gnome47.zip) |
| 48.8 | 48.8 | [GNOME 48 ZIP](https://github.com/fa8i/topbar-all-monitors/releases/download/v0.3.0/topbar-all-monitors%40fa8i.github.io-gnome48.zip) |
| 49.10 | 49.8 | [GNOME 49 ZIP](https://github.com/fa8i/topbar-all-monitors/releases/download/v0.3.0/topbar-all-monitors%40fa8i.github.io-gnome49.zip) |
| 50.1 | 50.1 | [GNOME 50 ZIP](https://github.com/fa8i/topbar-all-monitors/releases/download/v0.3.0/topbar-all-monitors%40fa8i.github.io-gnome50.zip) |
| 51.1 | 51.1 | [GNOME 51 ZIP](https://github.com/fa8i/topbar-all-monitors/releases/download/v0.3.0/topbar-all-monitors%40fa8i.github.io-gnome51.zip) |

[Release notes](https://github.com/fa8i/topbar-all-monitors/releases/tag/v0.3.0) · [SHA-256 checksums](https://github.com/fa8i/topbar-all-monitors/releases/download/v0.3.0/SHA256SUMS) · [Older releases](docs/releases.md#published-downloads)

[GNOME Extensions](https://extensions.gnome.org/extension/10094/top-bar-all-monitors/)
currently offers the previous release for GNOME 50.

## Install the downloaded ZIP

From the directory where you saved the combined ZIP, run

```sh
gnome-extensions install topbar-all-monitors@fa8i.github.io.zip
```

Log out and back in, then run

```sh
gnome-extensions enable topbar-all-monitors@fa8i.github.io
```

## Build from source

Run these commands from the repository root with Python 3 installed.

```sh
./scripts/package.sh
(cd dist && sha256sum --check SHA256SUMS)
```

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

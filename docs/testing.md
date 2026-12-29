# Testing and maintenance

## Reproduce the release checks

Use a Linux machine with Docker, Node.js and Python 3. The 50 runner uses
the installed Ubuntu GNOME Shell 50.1, GTK 4 and PyGObject in a private
Wayland session. The other runners use Fedora containers with no network
access at runtime. Building images and fetching Blur My Shell require network
access. The fixture enables Shell Eval only inside the disposable session.
Run the scripts from the repository root, never the fixture on your desktop.

```sh
node --test tests/*.test.mjs
./scripts/package.sh
(cd dist && sha256sum --check SHA256SUMS)
python3 scripts/fetch-blur-test-dependency.py
for major in 46 47 48 49 50 51; do
    ./scripts/test-release.sh "$major" || break
done
```

The runner prints the temporary results directory for each session.
Inspect `result.json`, `shell.log`, `session.log` and the screenshots there.
The test checks the installed file hashes against the ZIP, queries the
running Shell version and keeps version validation enabled.

| ZIP | Displays | Blur My Shell 80 |
| --- | --- | --- |
| Specific to each Shell major | 2 | Disabled |
| Specific to each Shell major | 2 | Loaded first |
| Combined 46 through 51 | 3 | Loaded after Top Bar All Monitors |

Each session uses a virtual pointer to open the calendar and Quick Settings,
toggle Activities and drag a maximized GTK window. It tests fullscreen on
each of the two displays, fractional scaling, primary changes, stacked and
reversed layouts, virtual output removal and restoration. Eight disable and
enable cycles alternate between open menus. The blur runs check placement,
effects, popup surfaces, static and dynamic blur, and reloading Blur My Shell.

## Reading the implementation

- [extension.js](../topbar-all-monitors@fa8i.github.io/extension.js) creates a
  box for each non-primary monitor. On layout changes the old boxes go away
  immediately. The next frame gives the primary controls their new size before
  they are mirrored. The box gets its public name and reserves space once its
  monitor can be identified. Overview transitions and unlock schedule a debounced refresh after the primary
  controls settle, waiting for clicks to finish and open menus to close.
  Disable cancels the frame callback, refresh timeout and idle work.
- [panel.js](../topbar-all-monitors@fa8i.github.io/panel.js) uses three
  `Clutter.Clone` actors inside clickable buttons. GNOME owns the original
  controls, status services and popup menus. Clone width and height follow the
  source allocation without expanding the copied content. The secondary button becomes the
  menu source while open so that a fullscreen window on the primary display
  cannot close it. Check restoration on close and when hiding a panel.
- Window dragging passes a device and event sequence through Shell 48.
  Shell 49 uses a sprite, and 50 and 51 start dragging with a click gesture.
  Retest this path and the menu source whenever porting to a new Shell.
- The extension does not patch prototypes, intercept timers or duplicate
  NetworkManager clients. Blur My Shell is a test dependency only.

## Limits

These tests use virtual Wayland outputs and software rendering. They do
not cover physical hot-plug, proprietary drivers, X11, touchscreen gestures,
screen readers or changes to network and audio hardware. Check those
separately before making claims about them. Scripts exercise stock Shell
controls. Extensions that replace the controls can change their behavior.

Shexli 0.2.1 reports EGO-M-004 for both archives declaring Shell 51. The
metadata rule in that release treats every major above 50 as a future
version. Keep the 51.1 runtime test and check the current GNOME review
guidelines before submission. The automated scanner cannot establish
maintainership or guarantee approval.

## Candidate verification

The six Shell versions listed in the README passed all three configurations.
The 18 sessions covered 144 disable and enable cycles. A separate repeat of
all three configurations on 49.10 also passed. All seven ZIPs rebuilt with
identical SHA-256 checksums from a clean checkout of the staged source.

Clutter printed allocation warnings for unnamed actors during virtual
display changes. The same warnings occurred in control sessions without
Top Bar All Monitors on each of the six Shell versions. The final runs had
no JavaScript errors, critical messages or allocation warnings naming the
secondary panels or their clones.


## Physical-display regression: stretched or clipped clones

On Ubuntu 26.04.1 with GNOME Shell 50.1 on Wayland, the secondary clock and
Quick Settings icons could become stretched and then clipped after opening
the application grid or unlocking. Disabling and enabling the extension
restored their appearance temporarily. The local fix was confirmed by the
reporter on 1920×1080 and 2560×1080 displays, both at 100% scale.

After loading the changed code in a new login session, open and close the
application grid, then lock and unlock the session. Repeat both transitions
and check the secondary clock and status icons. Also check that their menus
still open on the clicked monitor. Unit tests cover refresh scheduling,
cleanup, click/menu deferral and size bindings; virtual software-rendered displays cannot establish
that the original physical-display rendering problem is fixed.
